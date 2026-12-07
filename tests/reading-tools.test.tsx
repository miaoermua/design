// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ReadingAside, ReadingInline } from '@/components/reading/reading-tools'
import type { SubscribeOptions } from '@/features/interactions'
import type { TocItem } from '@/lib/content/markdown'

/**
 * 阅读辅助区的结构约束
 *
 * 这些断言都是「位置关系 / 跟随前提」，不是像素：
 * - 回到顶部顶替原竖向进度条的位置（目录下方），自带进度环；
 * - 侧栏 sticky 容器**不设 min-height**——否则无目录短文里容器高于 aside 父级，
 *   sticky 彻底失效（「目录/回顶不跟随」的回归点）；
 * - 悬浮操作组 portal 到 body，不留在侧栏 sticky 列里（脱锚回归点）。
 * 像素交给视觉采集脚本。
 *
 * 同一组操作入口有多份实例（移动端文末 + 悬浮竖排 + 悬浮横排——点赞状态共享
 * 见 action-rail.tsx），涉及操作组的查找用 getAllByRole，位置断言只认文档
 * 顺序里的第一份（移动端文末那份）。
 */

afterEach(cleanup)

const ITEMS: TocItem[] = [
  { id: 'first', text: '第一节', depth: 2 },
  { id: 'second', text: '第二节', depth: 2 },
]

const SUBSCRIBE: SubscribeOptions = { enabled: false, types: [], channels: [] }
const ACTION_RAIL = {
  id: '42',
  type: 'Post' as const,
  shareUrl: null,
  like: true,
  subscribe: SUBSCRIBE,
}
const DONATE = { label: '赞赏', qrcodes: [{ name: '微信', url: 'https://a.example/qr.png' }] }

/** 桌面侧栏的目录块（`hidden xl:block`）：目录标题与回顶都住在里面 */
function desktopColumn(): HTMLElement {
  return screen.getByText('目录').parentElement as HTMLElement
}

describe('ReadingAside 侧栏（sticky 跟随）', () => {
  it('目录标题在上、回到顶部在下，同处侧栏目录块', () => {
    render(<ReadingAside items={ITEMS} targetId="reading-root" actionRail={ACTION_RAIL} />)
    const column = desktopColumn()
    const backToTop = screen.getAllByRole('button', { name: '回到顶部' })[0]!

    expect(column.contains(backToTop)).toBe(true)
    expect(column.firstElementChild).toBe(screen.getByText('目录'))
    // 回顶包在 `mt-4` 容器里，是目录块的最后一个子节点
    const last = column.lastElementChild as HTMLElement
    expect(last.contains(backToTop)).toBe(true)
    expect(last.children).toHaveLength(1)
  })

  it('回顶顶替原竖向进度条：自带进度环，进度信息不丢', () => {
    render(<ReadingAside items={ITEMS} targetId="reading-root" actionRail={ACTION_RAIL} />)
    const backToTop = screen.getAllByRole('button', { name: '回到顶部' })[0]!

    expect(backToTop.getAttribute('data-reading-progress')).not.toBeNull()
    // 侧栏不再出现独立的竖向进度条：唯一的进度读数就在回顶按钮上
    expect(document.querySelectorAll('[data-reading-progress]').length).toBe(
      screen.getAllByRole('button', { name: '回到顶部' }).length,
    )
  })

  it('侧栏 sticky 容器不设 min-height（无目录短文仍可跟随）', () => {
    render(<ReadingAside items={ITEMS} targetId="reading-root" actionRail={ACTION_RAIL} />)
    const column = desktopColumn()
    const sticky = column.parentElement as HTMLElement

    expect(sticky.className).toContain('xl:sticky')
    expect(sticky.className).toContain('xl:top-28')
    expect(sticky.className).not.toMatch(/min-h/)
  })

  it('短正文没有目录时：侧栏仍留回顶并带进度环（跟随不丢）', () => {
    render(<ReadingAside items={[ITEMS[0]]} targetId="reading-root" actionRail={ACTION_RAIL} />)

    expect(screen.queryByRole('navigation', { name: '本文目录' })).toBeNull()
    const backToTop = screen.getAllByRole('button', { name: '回到顶部' })[0]!
    expect(backToTop.getAttribute('data-reading-progress')).not.toBeNull()
  })

  it('赞赏入口由阅读辅助栏独立承载，不混入文章操作组', () => {
    render(
      <ReadingAside items={ITEMS} targetId="reading-root" actionRail={ACTION_RAIL} donate={DONATE} />,
    )
    const group = screen.getAllByRole('group', { name: '文章操作' })[0]!
    const donate = screen.getAllByRole('button', { name: '赞赏' })[0]!

    expect(group.contains(donate)).toBe(false)
  })

  it('回到顶部是操作组之外的次级操作', () => {
    render(<ReadingAside items={ITEMS} targetId="reading-root" actionRail={ACTION_RAIL} />)
    const group = screen.getAllByRole('group', { name: '文章操作' })[0]!
    const backToTop = screen.getAllByRole('button', { name: '回到顶部' })[0]!

    expect(group.contains(backToTop)).toBe(false)
  })
})

describe('ReadingAside 悬浮操作组（portal + fixed）', () => {
  it('悬浮层 portal 到 body，不留在侧栏 sticky 列里', async () => {
    const { container } = render(
      <ReadingAside items={ITEMS} targetId="reading-root" actionRail={ACTION_RAIL} />,
    )
    const aside = container.querySelector('.reading-aside') as HTMLElement

    // portal 宿主在 0ms 宏任务里挂载，等图标组出现
    await waitFor(() => {
      expect(screen.getAllByRole('group', { name: '文章操作' }).length).toBeGreaterThanOrEqual(3)
    })
    // 侧栏内只剩移动端文末那一份操作组；竖排/横排两份都在 body 的 portal 层
    expect(aside.querySelectorAll('[role="group"]').length).toBe(1)
  })
})

describe('ReadingInline 移动端折叠目录', () => {
  it('折叠标题行同样带进度环，且标题在环之前', () => {
    render(<ReadingInline items={ITEMS} targetId="reading-root" />)
    const summary = document.querySelector('summary') as HTMLElement
    const ring = summary.querySelector('[data-reading-progress]') as HTMLElement

    expect(summary.textContent).toContain('目录')
    expect(ring).toBeTruthy()
    expect(
      screen.getByText('目录').compareDocumentPosition(ring) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('没有目录时不渲染折叠块，但进度环仍在', () => {
    render(<ReadingInline items={[ITEMS[0]]} targetId="reading-root" />)

    expect(document.querySelector('summary')).toBeNull()
    expect(document.querySelector('[data-reading-progress]')).toBeTruthy()
  })
})
