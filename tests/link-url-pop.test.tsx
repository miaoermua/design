// @vitest-environment jsdom

import { act, cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LinkUrlEnhancer } from '@/components/markdown/link-url-enhancer'
import { renderMarkdown } from '@/lib/content/markdown'

/**
 * 正文链接 URL 浮窗（采纳自 Shiro MarkdownLink + FloatPopover）
 *
 * 钉住四件事：hover 外链弹出 href 原文卡、锚点 / 脚注 / 相对链接不弹、
 * 卸载与移开指针后卡片退场、浮窗内容取自 href 属性而不是链接文字。
 */

async function mount(markdown: string): Promise<HTMLElement> {
  const { html } = await renderMarkdown(markdown)
  const view = render(
    <>
      <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
      <LinkUrlEnhancer />
    </>,
  )
  return view.container
}

function cards(): HTMLElement[] {
  return [...document.body.querySelectorAll<HTMLElement>('.md-link-pop')]
}

function fireHover(link: HTMLElement): void {
  act(() => {
    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))
  })
}

function fireOut(link: HTMLElement): void {
  act(() => {
    link.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }))
  })
}

beforeEach(() => {
  document.body.innerHTML = ''
})

afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
})

describe('链接 URL 浮窗', () => {
  it('hover 外部链接时弹出显示 href 原文的卡片', async () => {
    const container = await mount('[示例](https://example.com/some/long/path)')
    const link = container.querySelector('a')!
    expect(link).toBeDefined()

    fireHover(link)
    const pop = cards()
    expect(pop).toHaveLength(1)
    expect(pop[0].querySelector('.md-link-pop__url')?.textContent).toBe(
      'https://example.com/some/long/path',
    )
    expect(pop[0].getAttribute('role')).toBe('tooltip')
  })

  it('标题锚点、脚注引用与相对链接不弹', async () => {
    const container = await mount('# 标题\n\n[脚注][fn]\n\n[内部](/posts/x)\n\n[...]: #fn-note')
    // heading-anchor 在标题里
    const heading = container.querySelector('h1')!
    fireHover(heading.querySelector('a')!)
    expect(cards()).toHaveLength(0)

    // 站内相对链接
    const inner = [...container.querySelectorAll('a')].find((a) =>
      a.getAttribute('href')?.startsWith('/'),
    )
    if (inner) {
      fireHover(inner)
      expect(cards()).toHaveLength(0)
    }
  })

  it('移开指针后卡片退场（先播退场类，再摘除）', async () => {
    vi.useFakeTimers()
    try {
      const container = await mount('[示例](https://example.com/a)')
      const link = container.querySelector('a')!
      fireHover(link)
      const pop = cards()[0]

      fireOut(link)
      // hide 延迟 120ms 后开始退场
      act(() => {
        vi.advanceTimersByTime(150)
      })
      expect(pop.classList.contains('md-link-pop--out')).toBe(true)
      // 退场 200ms 后从 DOM 摘除
      act(() => {
        vi.advanceTimersByTime(250)
      })
      expect(document.body.contains(pop)).toBe(false)
    } finally {
      vi.useRealTimers()
    }
  })

  it('卸载时清掉残留卡片', async () => {
    const view = render(
      <>
        <div
          className="prose"
          dangerouslySetInnerHTML={{ __html: '<a href="https://example.com/a">示例</a>' }}
        />
        <LinkUrlEnhancer />
      </>,
    )
    const link = view.container.querySelector('a')!
    fireHover(link)
    expect(cards()).toHaveLength(1)

    view.unmount()
    // 卸载走 hide()：退场动画 200ms 后摘除
    expect(cards()).toHaveLength(1)
    await new Promise((resolve) => setTimeout(resolve, 260))
    expect(cards()).toHaveLength(0)
  })
})
