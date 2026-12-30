// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { ArticleCopyright, LICENSE_URL } from '@/components/reading/article-copyright'
import { ArticleInfo } from '@/components/reading/article-info'
import { t } from '@/lib/i18n/dictionary'
import { stripCssComments, normalizeEol } from './helpers/design-tokens'

/**
 * 版权区块与文章信息的拆分
 *
 * 参照 Shiro 的 PostCopyright / NoteMetaCC：文章页的许可条款从信息
 * `<dl>` 里拆出来独立成段，日记页收缩成 meta 行末尾的一个 CC 图标。
 * 这里钉住三件事：
 *   1. ArticleInfo 只输出事实（谁写的、链接、时间），不再夹带条款；
 *   2. ArticleCopyright 独立渲染、链接是短名、全称在 tooltip 与 title 里；
 *   3. 日记页真的挂上了 CC 图标链接（页面源码契约，页面本身是 RSC 不便整页渲染）。
 */

const READING_CSS = stripCssComments(
  normalizeEol(readFileSync(join(process.cwd(), 'src/design-system/styles/reading.css'), 'utf8')),
)
const GLOBALS_CSS = normalizeEol(readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8'))

const INFO_PROPS = {
  title: '第一篇文章',
  author: '喵二',
  url: 'https://blog.example/posts/tech/hello',
  publishedAt: '2026-01-01T00:00:00+08:00',
  modifiedAt: null,
  timeZone: 'Asia/Shanghai',
} as const

afterEach(() => {
  cleanup()
})

describe('ArticleInfo：只输出事实，不带许可条款', () => {
  it('不再渲染商业转载说明与许可链接', () => {
    const { container } = render(<ArticleInfo {...INFO_PROPS} locale="zh-CN" />)
    expect(container.textContent).not.toContain('商业转载')
    expect(container.querySelector('a[href*="creativecommons.org"]')).toBeNull()
    // 旧类名随之消亡：样式不再有生产者
    expect(container.querySelector('.article-info__license')).toBeNull()
  })

  it('showLicense 属性已从组件移除（传了也是条款归 ArticleCopyright）', () => {
    const { container } = render(
      // @ts-expect-error 旧调用点（showLicense）应被类型层拦下
      <ArticleInfo {...INFO_PROPS} locale="zh-CN" showLicense />,
    )
    expect(container.textContent).not.toContain('商业转载')
  })
})

describe('ArticleCopyright：独立条款区块', () => {
  it('showLicense=false 时整块不渲染：没有声明不等于默认允许转载', () => {
    const { container } = render(<ArticleCopyright locale="zh-CN" />)
    expect(container.querySelector('#copyright')).toBeNull()
  })

  it('id="copyright"，链接文字是短名，指向官方协议页', () => {
    const { container } = render(<ArticleCopyright locale="zh-CN" showLicense />)
    const section = container.querySelector('#copyright')
    expect(section).not.toBeNull()

    const link = container.querySelector<HTMLAnchorElement>(`a[href="${LICENSE_URL}"]`)
    expect(link).not.toBeNull()
    expect(link?.textContent).toBe(t('zh-CN', 'article.info.licenseName'))
    expect(link?.textContent).toBe('CC BY-NC-SA 4.0')
    expect(link?.getAttribute('target')).toBe('_blank')
    expect(link?.getAttribute('rel')).toContain('noreferrer')
  })

  it('协议全称进 tooltip 与 title：悬停可见、触屏有兜底', () => {
    const { container } = render(<ArticleCopyright locale="zh-CN" showLicense />)
    const full = t('zh-CN', 'article.info.licenseFull')
    expect(container.querySelector('[role="tooltip"]')?.textContent).toBe(full)
    expect(container.querySelector('a[title]')?.getAttribute('title')).toBe(full)
  })

  it('商业转载说明仍在条款段落里', () => {
    const { container } = render(<ArticleCopyright locale="zh-CN" showLicense />)
    expect(container.textContent).toContain(t('zh-CN', 'article.info.commercial'))
  })

  it('英文 locale 输出英文文案，链接文字不变（短名不翻译）', () => {
    const { container } = render(<ArticleCopyright locale="en" showLicense />)
    const link = container.querySelector<HTMLAnchorElement>(`a[href="${LICENSE_URL}"]`)
    expect(link?.textContent).toBe('CC BY-NC-SA 4.0')
    expect(container.textContent).toContain(t('en', 'article.info.commercial'))
  })
})

describe('样式契约：版权区块的边线与 tooltip', () => {
  it('.article-copyright 有顶线与条款样式，旧 .article-info__license 已删除', () => {
    expect(READING_CSS).toMatch(/\.article-copyright \{[^}]*border-top:/)
    expect(READING_CSS).toContain('.article-copyright {')
    expect(READING_CSS).toContain('.article-copyright__license {')
    expect(READING_CSS).toContain('.article-copyright__tooltip {')
    // 三无才删：组件与测试里的生产者已撤，样式不能留
    expect(READING_CSS).not.toContain('.article-info__license')
  })

  it('.article-copyright 注册进 globals.css 的圆角顶线体系；.article-info 已不再画线', () => {
    for (const selector of ['.article-copyright,', '.article-copyright::before,']) {
      expect(GLOBALS_CSS).toContain(selector)
    }
    // 文末页脚只保留「事实 / 条款」之间这一条线：信息区块自身的顶线已撤，
    // 选择器若仍留在名单里就是没有 border 的死规则
    expect(GLOBALS_CSS).not.toMatch(/^\.article-info(::before)?,$/m)
  })

  it('日记 CC 徽标样式存在', () => {
    expect(READING_CSS).toContain('.article-cc-badge {')
    expect(READING_CSS).toContain('.article-cc-badge__tooltip {')
  })
})

describe('页面契约：日记页的 CC 图标', () => {
  const note = readFileSync(join(process.cwd(), 'src/app/notes/[nid]/page.tsx'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n')

  it('meta 行挂上 CC 图标链接，指向官方协议页且带全称', () => {
    expect(note).toContain('<CcIcon')
    expect(note).toContain(`href={LICENSE_URL}`)
    expect(note).toContain(`aria-label={t(locale, 'article.info.licenseFull')}`)
    expect(note).toContain(`title={t(locale, 'article.info.licenseFull')}`)
  })

  it('日记页不渲染文章页那种条款段落', () => {
    expect(note).not.toContain('ArticleCopyright')
    expect(note).not.toContain("'article.info.commercial'")
  })
})

describe('页面契约：文章页的独立版权区块', () => {
  const post = readFileSync(join(process.cwd(), 'src/app/posts/[category]/[slug]/page.tsx'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n')

  it('ArticleInfo 不再传 showLicense，条款改由 ArticleCopyright 承接', () => {
    const infoCall = post.slice(post.indexOf('<ArticleInfo'), post.indexOf('/>'))
    expect(infoCall).not.toContain('showLicense')
    expect(post).toContain('<ArticleCopyright')
    expect(post).toContain('showLicense={article.copyright}')
  })
})
