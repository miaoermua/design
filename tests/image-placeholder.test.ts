/**
 * 正文图模糊占位（blurhash / thumbhash）+ 相册 Grid 布局的契约测试。
 *
 * 钉住四条边界：
 *   1. 命中占位元数据 → 只输出 data 属性，不写行内背景（透明图会一直垫着它）；
 *   2. 未命中 → 一个属性都不加，输出与旧版逐字节一致；
 *   3. sanitize 只认本次渲染登记过的 src，作者手写同名属性被摘掉；
 *   4. `::: gallery layout=grid` 输出 data-layout，默认 gallery/carousel 仍是 track。
 */

import { describe, expect, it } from 'vitest'
import { imagePlaceholderIndex } from '@/lib/content/inline-media'
import { renderMarkdown } from '@/lib/content/markdown'

const A = 'https://static.example.com/notes/a.webp'
const B = 'https://static.example.com/notes/b.webp'

function imgTag(html: string, src: string): string {
  const match = new RegExp(`<img[^>]*src="${src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`).exec(html)
  if (!match) throw new Error(`没有渲染出 ${src}`)
  return match[0]
}

describe('imagePlaceholderIndex：只收有占位信息的图片附件', () => {
  it('收下主色 + blurhash + thumbhash', () => {
    const index = imagePlaceholderIndex([
      {
        src: A,
        kind: 'image',
        accent: '#1a1a1a',
        blurHash: 'UxQ0XHay-;WBt7fQRjay~qj[IUofRjj@xuj[',
        thumbHash: '9JoGPCQYODg4ODg4OB4ITYBB',
      },
    ])
    expect(index.get(A)).toEqual({
      accent: '#1a1a1a',
      blurHash: 'UxQ0XHay-;WBt7fQRjay~qj[IUofRjj@xuj[',
      thumbHash: '9JoGPCQYODg4ODg4OB4ITYBB',
    })
  })

  it('丢掉非法主色与非图片附件', () => {
    const index = imagePlaceholderIndex([
      { src: A, accent: 'javascript:alert(1)', blurHash: 'abc', kind: 'image' },
      { src: B, accent: '#fff', blurHash: 'abc', kind: 'video' },
    ])
    expect(index.get(A)?.accent).toBeUndefined()
    expect(index.get(A)?.blurHash).toBe('abc')
    expect(index.has(B)).toBe(false)
  })

  it('丢掉纯黑主色：透明图取色的产物，不代表画面', () => {
    const index = imagePlaceholderIndex([
      { src: A, kind: 'image', accent: '#000000', blurHash: 'U00000fQfQfQfQfQfQfQfQfQfQfQfQfQfQfQ' },
      { src: B, kind: 'image', accent: '#050505', blurHash: 'abc' },
    ])
    expect(index.has(A)).toBe(false)
    expect(index.get(B)?.accent).toBe('#050505')
  })
})

describe('正文图片占位属性', () => {
  it('命中时只输出 data 属性，不写行内背景', async () => {
    const placeholders = imagePlaceholderIndex([
      { src: A, kind: 'image', accent: '#1a1a1a', blurHash: 'abc' },
    ])
    const { html } = await renderMarkdown(`![一](${A})`, 'zh-CN', { imagePlaceholders: placeholders })
    const tag = imgTag(html, A)
    expect(tag).toContain('data-blurhash="abc"')
    expect(tag).toContain('data-accent="#1a1a1a"')
    expect(tag).not.toContain('background-color')
  })

  it('未命中时一个占位属性都不写', async () => {
    const { html } = await renderMarkdown(`![一](${A})`)
    const tag = imgTag(html, A)
    expect(tag).not.toContain('data-blurhash')
    expect(tag).not.toContain('data-thumbhash')
    expect(tag).not.toContain('data-accent')
    expect(tag).not.toContain('background-color')
  })

  it('sanitize 摘掉作者手写、未登记的占位属性', async () => {
    const { html } = await renderMarkdown(
      `<img src="${A}" alt="x" data-blurhash="fake" data-thumbhash="fake" data-accent="#ff0000" />`,
    )
    const tag = imgTag(html, A)
    expect(tag).not.toContain('data-blurhash')
    expect(tag).not.toContain('data-thumbhash')
    expect(tag).not.toContain('data-accent')
  })
})

describe('相册 Grid 布局', () => {
  const gallery = (body: string, open: string): string => [`::: ${open}`, body, ':::'].join('\n')

  it('默认 gallery 仍是 track（向后兼容）', async () => {
    const { html } = await renderMarkdown(gallery(`![](${A})`, 'gallery'))
    expect(html).toContain('data-layout="track"')
    expect(html).toContain('md-gallery--gallery')
  })

  it('layout=grid 输出 grid 标记与容器修饰类', async () => {
    const { html } = await renderMarkdown(gallery(`![](${A})\n![](${B})`, 'gallery layout=grid'))
    expect(html).toContain('data-layout="grid"')
    expect(html).toContain('md-gallery--gallery')
    expect(html.match(/md-gallery__item/g)).toHaveLength(2)
  })

  it('carousel 即使写了 layout=grid 也强制 track', async () => {
    const { html } = await renderMarkdown(gallery(`![](${A})`, 'carousel layout=grid'))
    expect(html).toContain('data-layout="track"')
    expect(html).toContain('md-gallery--carousel')
  })

  it('相册图也吃到占位属性', async () => {
    const placeholders = imagePlaceholderIndex([{ src: A, kind: 'image', accent: '#abcdef', blurHash: 'xyz' }])
    const { html } = await renderMarkdown(gallery(`![](${A})`, 'gallery'), 'zh-CN', {
      imagePlaceholders: placeholders,
    })
    const tag = imgTag(html, A)
    expect(tag).toContain('data-blurhash="xyz"')
    expect(tag).toContain('data-accent="#abcdef"')
  })
})
