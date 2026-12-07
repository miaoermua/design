import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseThemeConfig } from '@/core/config/theme'
import { needsIconStylesheets, toSocialItems } from '@/lib/social'

/**
 * 社交入口渲染以 Theme Snippet 为唯一来源：接口资料中的 social_ids
 * 继续属于 API 契约，但不参与首页社交图标的选择或补全。
 */

describe('Social：主题配置是展示来源', () => {
  it('按 theme.social.items 的顺序映射链接、图标与颜色', () => {
    const social = parseThemeConfig({
      social: {
        items: [
          {
            url: 'https://github.com/miaoermua',
            title: 'GitHub',
            icon: { type: 'builtin', name: 'github' },
            color: '#2AABEE',
          },
          {
            url: 'mailto:hi@example.com',
            title: 'Email',
            icon: { type: 'css', name: 'fa fa-at' },
          },
        ],
      },
    }).social

    expect(toSocialItems(social)).toEqual([
      {
        id: 'theme:0',
        title: 'GitHub',
        url: 'https://github.com/miaoermua',
        icon: { type: 'builtin', name: 'github' },
        color: '#2AABEE',
      },
      {
        id: 'theme:1',
        title: 'Email',
        url: 'mailto:hi@example.com',
        icon: { type: 'css', name: 'fa fa-at' },
        color: null,
      },
    ])
  })

  it('空主题项目不会从其它资料补出图标', () => {
    expect(toSocialItems(parseThemeConfig({ social: {} }).social)).toEqual([])
  })

  it('首页只把 theme.social 交给社交列表，不读取 owner.socialIds', () => {
    const source = readFileSync(new URL('../src/app/page.tsx', import.meta.url), 'utf8')
    expect(source).toContain('toSocialItems(theme.social)')
    expect(source).not.toContain('owner?.socialIds')
  })

  it('旧字段 order / icons 不进入解析结果', () => {
    const social = parseThemeConfig({
      social: { order: ['github'], icons: { github: 'rss' } },
    }).social
    expect(Object.keys(social).sort()).toEqual(['enabled', 'iconStylesheets', 'items'])
  })
})

describe('Social：频道标记', () => {
  it('默认 false：普通社交链接不会被当成订阅频道', () => {
    const social = parseThemeConfig({
      social: { items: [{ url: 'https://t.me/a', title: 'A' }] },
    }).social
    expect(social.items[0]?.channel).toBe(false)
  })

  it('只有布尔 true 才算频道，字符串 "true" 不算', () => {
    const social = parseThemeConfig({
      social: {
        items: [
          { url: 'https://t.me/a', title: 'A', channel: true },
          { url: 'https://t.me/b', title: 'B', channel: 'true' },
          { url: 'https://t.me/c', title: 'C', channel: 1 },
        ],
      },
    }).social
    expect(social.items.map((item) => item.channel)).toEqual([true, false, false])
  })
})

describe('Social：图标样式表按需加载', () => {
  it('有 css 图标且配了样式表才需要加载', () => {
    const social = parseThemeConfig({
      social: {
        items: [{ url: 'https://a.example', icon: { type: 'css', name: 'fa fa-at' } }],
        icon_stylesheets: ['https://cdn.example/all.css'],
      },
    }).social
    expect(needsIconStylesheets(social)).toBe(true)
  })

  it('只有 builtin 图标时不加载', () => {
    const social = parseThemeConfig({
      social: {
        items: [{ url: 'https://a.example', icon: { type: 'builtin', name: 'github' } }],
        icon_stylesheets: ['https://cdn.example/all.css'],
      },
    }).social
    expect(needsIconStylesheets(social)).toBe(false)
  })

  it('有 css 图标但没配样式表时也不加载', () => {
    const social = parseThemeConfig({
      social: {
        items: [{ url: 'https://a.example', icon: { type: 'css', name: 'fa fa-at' } }],
      },
    }).social
    expect(needsIconStylesheets(social)).toBe(false)
  })
})

describe('Social：极端品牌色归一', () => {
  const withColor = (color: string) =>
    toSocialItems({
      items: [{ title: 'GitHub', url: 'https://github.com/a', icon: null, color, channel: false }],
    })[0]?.color

  it('近黑与近白品牌色落回 null', () => {
    expect(withColor('#181717')).toBeNull()
    expect(withColor('#000')).toBeNull()
    expect(withColor('#ffffff')).toBeNull()
    expect(withColor('#fff')).toBeNull()
  })

  it('中间亮度品牌色与语义 Token 保留原值', () => {
    expect(withColor('#2AABEE')).toBe('#2AABEE')
    expect(withColor('#FB7299')).toBe('#FB7299')
    expect(withColor('var(--accent-strong)')).toBe('var(--accent-strong)')
  })
})
