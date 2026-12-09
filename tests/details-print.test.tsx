// @vitest-environment jsdom

import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DetailsPrintEnhancer } from '@/components/markdown/details-print-enhancer'
import { renderMarkdown } from '@/lib/content/markdown'

/**
 * 折叠块的打印行为
 *
 * `::: details` 在纸面上必须是展开的：收起的内容打印出来只剩一行概要，读者拿到的
 * 是一篇缺段落的文章。这里钉住三件事 —— 打印前展开、打印后按原状收回、作者原本
 * 就展开的块不被打扰。
 */

async function mount(markdown: string): Promise<HTMLElement> {
  const { html } = await renderMarkdown(markdown)
  const view = render(
    <>
      <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
      <DetailsPrintEnhancer />
    </>,
  )
  return view.container
}

function getDetails(container: HTMLElement, index = 0): HTMLDetailsElement {
  const node = container.querySelectorAll<HTMLDetailsElement>('.md-details')[index]
  if (!node) throw new Error('details not found')
  return node
}

const MARKDOWN = ['::: details 展开看看', '折叠里的正文', ':::'].join('\n')

afterEach(() => {
  cleanup()
})

describe('折叠块打印增强', () => {
  it('服务端产出的折叠块默认收起', async () => {
    const { html } = await renderMarkdown(MARKDOWN)
    expect(html).toContain('<details class="md-details">')
    expect(html).not.toContain('open')
  })

  it('打印前展开收起的块，打印后还原', async () => {
    const container = await mount(MARKDOWN)
    const node = getDetails(container)

    await waitFor(() => expect(node.open).toBe(false))

    window.dispatchEvent(new Event('beforeprint'))
    expect(node.open).toBe(true)

    window.dispatchEvent(new Event('afterprint'))
    expect(node.open).toBe(false)
  })

  it('作者手动展开的块在打印结束后保持展开', async () => {
    const container = await mount(MARKDOWN)
    const node = getDetails(container)

    await waitFor(() => expect(node.open).toBe(false))
    node.open = true

    window.dispatchEvent(new Event('beforeprint'))
    window.dispatchEvent(new Event('afterprint'))

    // 只收我们临时打开的那一批；读者自己打开的块不能被关掉
    expect(node.open).toBe(true)
  })

  it('卸载时把临时展开的块收回', async () => {
    const container = await mount(MARKDOWN)
    const node = getDetails(container)
    await waitFor(() => expect(node.open).toBe(false))

    window.dispatchEvent(new Event('beforeprint'))
    expect(node.open).toBe(true)

    cleanup()
    expect(node.open).toBe(false)
  })
})
