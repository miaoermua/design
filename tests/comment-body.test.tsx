// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CommentBody } from '@/features/comments/components/comment-body'
import { parseCommentBody } from '@/lib/content/comment-body'
import { KAOMOJI } from '@/lib/content/kaomoji'

/**
 * 评论正文：受限 Markdown
 *
 * 钉三件事：常用语法真的渲染；颜文字一笔不少；访客输入变不成标签或危险链接。
 */

afterEach(() => {
  cleanup()
})

function html(text: string): HTMLElement {
  const { container } = render(<CommentBody blocks={parseCommentBody(text)} />)
  return container.firstElementChild as HTMLElement
}

describe('评论 Markdown：常用语法', () => {
  it('链接渲染成新窗口打开、不传权重的外链', () => {
    const root = html('博客是基于 [mix-space](https://mx-space.js.org) 搭建的')
    const link = root.querySelector('a')
    expect(root.textContent).toBe('博客是基于 mix-space 搭建的')
    expect(link?.getAttribute('href')).toBe('https://mx-space.js.org')
    expect(link?.getAttribute('target')).toBe('_blank')
    expect(link?.getAttribute('rel')).toContain('nofollow')
    expect(link?.getAttribute('rel')).toContain('noopener')
  })

  it('裸链接在全角标点处截断', () => {
    const root = html('见 https://a.com/x，你好')
    expect(root.querySelector('a')?.getAttribute('href')).toBe('https://a.com/x')
    expect(root.textContent).toBe('见 https://a.com/x，你好')
  })

  it('强调、删除线、代码、引用与列表', () => {
    const root = html('**粗** *斜* ~~删~~ `a<b`\n\n> 引用\n\n- 一\n- 二\n\n```js\nlet a\n```')
    expect(root.querySelector('strong')?.textContent).toBe('粗')
    expect(root.querySelector('em')?.textContent).toBe('斜')
    expect(root.querySelector('del')?.textContent).toBe('删')
    expect(root.querySelector('p > code')?.textContent).toBe('a<b')
    expect(root.querySelector('blockquote')?.textContent).toBe('引用')
    expect(root.querySelectorAll('li')).toHaveLength(2)
    expect(root.querySelector('pre')?.textContent).toBe('let a')
  })

  it('保留单个换行，语气波浪号不当删除线', () => {
    const root = html('第一行\n第二行 喵~ 好耶~')
    expect(root.textContent).toBe('第一行\n第二行 喵~ 好耶~')
    expect(root.querySelector('del')).toBeNull()
  })
})

describe('评论 Markdown：颜文字', () => {
  it('Shiro 写入的反斜杠转义被还原', () => {
    expect(html(String.raw`爱玩csgo \(\*・ω・\)ﾉ`).textContent).toBe('爱玩csgo (*・ω・)ﾉ')
    expect(html(String.raw`多来看看 \(╯✧▽✧\)╯`).textContent).toBe('多来看看 (╯✧▽✧)╯')
  })

  it('面板里的每一条颜文字单独出现时原样显示', () => {
    for (const kaomoji of KAOMOJI) {
      const root = html(kaomoji)
      expect(root.textContent).toBe(kaomoji)
      expect(root.querySelector('em, strong, code, del, blockquote')).toBeNull()
      cleanup()
    }
  })

  it('同一条评论里的多个颜文字不会互相配对成语法', () => {
    const text = '(*´▽`*) 好 (o´∀`o) 再来 (*^‿^*)'
    const root = html(text)
    expect(root.textContent).toBe(text)
    expect(root.querySelector('em, code')).toBeNull()
  })

  it('行首的 >_< 不是引用', () => {
    const root = html('>_< 好难')
    expect(root.textContent).toBe('>_< 好难')
    expect(root.querySelector('blockquote')).toBeNull()
  })
})

describe('评论 Markdown：访客输入边界', () => {
  it('原始 HTML 只作为文字显示', () => {
    const text = '<img src=x onerror=alert(1)> <script>alert(1)</script>'
    const root = html(text)
    expect(root.querySelector('img, script')).toBeNull()
    expect(root.textContent).toBe(text)
  })

  it.each(['javascript:alert(1)', 'data:text/html,x', '/admin', '//evil.test'])(
    '不放行 %s',
    (href) => {
      const root = html(`[点我](${href})`)
      expect(root.querySelector('a')).toBeNull()
      expect(root.textContent).toBe('点我')
    },
  )

  it('图片降级成链接，不替访客加载第三方图', () => {
    const root = html('![截图](https://img.test/a.png)')
    expect(root.querySelector('img')).toBeNull()
    expect(root.querySelector('a')?.getAttribute('href')).toBe('https://img.test/a.png')
    expect(root.textContent).toBe('截图')
  })
})
