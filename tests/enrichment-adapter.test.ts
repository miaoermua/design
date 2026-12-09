import { describe, expect, it } from 'vitest'
import { toEnrichments } from '@/lib/api/adapters/enrichment'

/**
 * 线上 v2 实测形状（`GET /posts/:category/:slug` 根上的 `enrichments`）：
 * 顶层键被序列化成 snake_case，core 写进 JSON 列的内部字段是 camelCase。
 * 这两件事必须同时成立，否则卡片会静默丢图。
 */
const SELF_ENTRY = {
  url: '/posts/network/catwrt',
  title: 'CatWrt 固件',
  subtype: 'post',
  category: 'self',
  fetched_at: '2026-12-09T08:06:21.619Z',
  attributes: [{ key: 'type', label: 'Type', value: 'Post', format: 'text' }],
  description: '一篇关于固件的文章',
}

const GH_ENTRY = {
  url: 'https://github.com/mx-space/core',
  title: 'mx-space/core',
  subtype: 'repo',
  category: 'github',
  fetched_at: '2026-12-09T07:36:31.472Z',
  thumbnail_image: { url: 'https://a.test/avatar.png', width: 460, height: 460 },
  attributes: [
    { key: 'stars', label: 'Stars', value: 1284, format: 'number' },
    { key: 'language', label: 'Language', value: 'TypeScript', format: 'text' },
  ],
}

describe('enrichments 适配', () => {
  it('键保持原文，值是卡片可用的形状', () => {
    const map = toEnrichments({
      'https://www.miaoer.net/posts/network/catwrt': SELF_ENTRY,
      'https://github.com/mx-space/core': GH_ENTRY,
    })

    expect(Object.keys(map)).toEqual([
      'https://www.miaoer.net/posts/network/catwrt',
      'https://github.com/mx-space/core',
    ])
    expect(map['https://github.com/mx-space/core']?.title).toBe('mx-space/core')
  })

  it('图片字段 snake / camel 双读，宽高随图带上', () => {
    const map = toEnrichments({ a: GH_ENTRY })
    expect(map.a?.thumbnailImage).toEqual({
      url: 'https://a.test/avatar.png',
      width: 460,
      height: 460,
      alt: undefined,
    })

    // 真 payload 只会出现一种写法：`readField` 是「有 snake 键就用 snake」，
    // 显式塞一个 `thumbnail_image: undefined` 反而会挡住 camel 分支，故只给 camel
    const { thumbnail_image: _snake, ...camelOnly } = GH_ENTRY
    const camel = toEnrichments({
      a: { ...camelOnly, thumbnailImage: { url: 'https://a.test/x.png' } },
    })
    expect(camel.a?.thumbnailImage?.url).toBe('https://a.test/x.png')
  })

  it('属性表保留 key / value / label / format，脏值丢掉', () => {
    const map = toEnrichments({
      a: {
        ...GH_ENTRY,
        attributes: [...GH_ENTRY.attributes, { key: '', value: 1 }, { key: 'ok', value: { x: 1 } }],
      },
    })
    expect(map.a?.attributes).toEqual([
      { key: 'stars', label: 'Stars', value: 1284, format: 'number' },
      { key: 'language', label: 'Language', value: 'TypeScript', format: 'text' },
    ])
  })

  it('没有 title 的条目整条丢弃（只剩边框比不出卡片更糟）', () => {
    const map = toEnrichments({ a: { url: 'https://a.test' }, b: GH_ENTRY })
    expect(Object.keys(map)).toEqual(['b'])
  })

  it('非对象输入一律退回空表', () => {
    expect(toEnrichments(undefined)).toEqual({})
    expect(toEnrichments(null)).toEqual({})
    expect(toEnrichments([])).toEqual({})
    expect(toEnrichments('x')).toEqual({})
  })
})
