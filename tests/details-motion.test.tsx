// @vitest-environment jsdom

import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DetailsMotionEnhancer } from '@/components/markdown/details-motion-enhancer'
import { renderMarkdown } from '@/lib/content/markdown'

/**
 * 折叠块开合动画
 *
 * 对齐 Shiro / Kami 的做法：用 JS 测出内容高度后补间 `height: auto`（它们是
 * MDetails + framer-motion Collapse）。这里不再依赖浏览器对 CSS `0 → auto` 的
 * 关键字插值——新版 Chrome 也出现过展开不补间、只有收起有动画。测试钉住：
 * 无论 interpolate-size 是否受支持都接管，点击 summary 驱动 `--details-block-size`，
 * 收起在 transitionend 后才真正关闭，summary 内的链接不被拦截。
 */

function stubSupports(): void {
  vi.stubGlobal('CSS', {
    supports: (query: string) =>
      query === 'selector(::details-content)' || query === 'interpolate-size',
  })
}

function stubReducedMotion(reduced: boolean): void {
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }))
}

async function mount(markdown: string): Promise<HTMLElement> {
  const { html } = await renderMarkdown(markdown)
  const view = render(
    <>
      <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
      <DetailsMotionEnhancer />
    </>,
  )
  return view.container
}

function getDetails(container: HTMLElement): HTMLDetailsElement {
  const node = container.querySelector<HTMLDetailsElement>('.md-details')
  if (!node) throw new Error('details not found')
  return node
}

function fireBlockSizeTransitionEnd(details: HTMLDetailsElement): void {
  const event = new Event('transitionend')
  Object.defineProperty(event, 'propertyName', { value: 'block-size' })
  details.dispatchEvent(event)
}

const MARKDOWN = ['::: details 展开看看', '折叠里的正文', ':::'].join('\n')

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('折叠块开合动画', () => {
  it('新版 Chrome（支持 interpolate-size）也接管，挂 data-details-motion=js', async () => {
    stubSupports()
    stubReducedMotion(false)
    const container = await mount(MARKDOWN)
    const scope = container.querySelector<HTMLElement>('.prose')
    await waitFor(() => {
      expect(scope?.dataset.detailsMotion).toBe('js')
    })
  })

  it('减少动态效果时直接走原生开关，不接管', async () => {
    stubSupports()
    stubReducedMotion(true)
    const container = await mount(MARKDOWN)
    const scope = container.querySelector<HTMLElement>('.prose')
    await waitFor(() => {
      expect(scope?.dataset.detailsMotion).toBeUndefined()
    })
  })

  it('点击 summary 展开：open 立即生效，动画结束后摘掉内联变量', async () => {
    stubSupports()
    stubReducedMotion(false)
    const container = await mount(MARKDOWN)
    const details = getDetails(container)
    const summary = details.querySelector('summary')
    if (!summary) throw new Error('summary not found')

    await waitFor(() => {
      expect(container.querySelector<HTMLElement>('.prose')?.dataset.detailsMotion).toBe('js')
    })

    summary.click()
    expect(details.open).toBe(true)
    expect(details.style.getPropertyValue('--details-block-size')).not.toBe('')

    fireBlockSizeTransitionEnd(details)
    expect(details.open).toBe(true)
    expect(details.style.getPropertyValue('--details-block-size')).toBe('')
  })

  it('再次点击收起：动画结束前保持打开，transitionend 后才关闭', async () => {
    stubSupports()
    stubReducedMotion(false)
    const container = await mount(MARKDOWN)
    const details = getDetails(container)
    const summary = details.querySelector('summary')
    if (!summary) throw new Error('summary not found')

    await waitFor(() => {
      expect(container.querySelector<HTMLElement>('.prose')?.dataset.detailsMotion).toBe('js')
    })

    // 先展开并结束首段动画，得到稳定打开状态
    summary.click()
    fireBlockSizeTransitionEnd(details)
    expect(details.open).toBe(true)

    // 收起：过渡进行中 open 仍为 true（内容要被裁切着收回去），结束后才移除
    summary.click()
    expect(details.open).toBe(true)
    expect(details.style.getPropertyValue('--details-block-size')).toBe('0px')

    fireBlockSizeTransitionEnd(details)
    expect(details.open).toBe(false)
    expect(details.style.getPropertyValue('--details-block-size')).toBe('')
  })

  it('展开动画进行中再点一次会反向收起', async () => {
    stubSupports()
    stubReducedMotion(false)
    const container = await mount(MARKDOWN)
    const details = getDetails(container)
    const summary = details.querySelector('summary')
    if (!summary) throw new Error('summary not found')

    await waitFor(() => {
      expect(container.querySelector<HTMLElement>('.prose')?.dataset.detailsMotion).toBe('js')
    })

    summary.click()
    expect(details.open).toBe(true)

    // 不触发 transitionend，模拟动画中途再次点击
    summary.click()
    expect(details.open).toBe(true)
    fireBlockSizeTransitionEnd(details)
    expect(details.open).toBe(false)
  })

  it('summary 内的链接不被当成开合点击', async () => {
    stubSupports()
    stubReducedMotion(false)
    const container = render(
      <>
        <div className="prose">
          <details className="md-details">
            <summary>
              展开 <a href="https://example.com/x">链接</a>
            </summary>
            <div className="md-details__body">正文</div>
          </details>
        </div>
        <DetailsMotionEnhancer />
      </>,
    ).container
    const details = container.querySelector<HTMLDetailsElement>('.md-details')
    const link = container.querySelector<HTMLAnchorElement>('a')
    if (!details || !link) throw new Error('fixture not found')

    await waitFor(() => {
      expect(container.querySelector<HTMLElement>('.prose')?.dataset.detailsMotion).toBe('js')
    })

    // 阻止测试里真的跳转文档：增强器应把这个点击留给链接自己处理
    link.addEventListener('click', (event) => event.preventDefault())
    link.click()
    expect(details.open).toBe(false)
  })
})
