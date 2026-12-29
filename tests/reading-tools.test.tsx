// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ReadingAside } from '@/components/reading/reading-tools'
import type { SubscribeOptions } from '@/features/interactions'
import type { TocItem } from '@/lib/content/markdown'

/**
 * 阅读辅助区的结构约束
 *
 * 这些断言都是「位置关系 / 跟随前提」，不是像素：
 * - 阅读进度环独立成只读展示（目录标题行右侧），与回顶按钮**解耦**——
 *   进度不可点击，回顶不嵌进度（Shiro 同款：两个元素各干各的）；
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

const SUBSCRIBE: SubscribeOptions = { enabled: false, types: [], options: [] }
const ACTION_RAIL = {
  id: '42',
  type: 'Post' as const,
  shareUrl: null,
  like: true,
  subscribe: SUBSCRIBE,
}
const DONATE = { label: '赞赏', qrcodes: [{ name: '微信', url: 'https://a.example/qr.png' }] }

/** 桌面侧栏的目录块（标题行 flex 容器的父级）：目录标题、目录、回顶都住在里面 */
function desktopColumn(): HTMLElement {
  return screen.getByText('目录').parentElement?.parentElement as HTMLElement
}

/**
 * 侧栏的回顶按钮按阅读进度显隐：jsdom 里进度初始为 0（页面在顶部），
 * 按钮处于 `aria-hidden` 隐藏态——`getAllByRole` 默认排除隐藏元素，
 * 所以查侧栏那份要用 `hidden: true` 或直接从 column 里取。
 */
describe('ReadingAside 侧栏（sticky 跟随）', () => {
  it('目录标题在上、回到顶部在下，同处侧栏目录块', () => {
    render(<ReadingAside items={ITEMS} targetId="reading-root" actionRail={ACTION_RAIL} />)
    const column = desktopColumn()
    // 侧栏回顶在顶部时是隐藏态（aria-hidden），从 column 里直接取
    const backToTop = column.querySelector<HTMLButtonElement>('button')!

    expect(backToTop).not.toBeNull()
    // 目录标题与进度环同行（标题行的 flex 容器是第一个子节点）
    expect(column.firstElementChild?.contains(screen.getByText('目录'))).toBe(true)
    // 回顶包在 `mt-4` 容器里，是目录块的最后一个子节点
    const last = column.lastElementChild as HTMLElement
    expect(last.contains(backToTop)).toBe(true)
    expect(last.children).toHaveLength(1)
  })

  it('回顶按钮按进度显隐：顶部隐藏（aria-hidden），滚开后才可聚焦', () => {
    render(<ReadingAside items={ITEMS} targetId="reading-root" actionRail={ACTION_RAIL} />)
    const column = desktopColumn()
    const backToTop = column.querySelector<HTMLButtonElement>('button')!

    // jsdom 进度初始 0：按钮隐藏且摘出可聚焦树
    expect(backToTop.getAttribute('aria-hidden')).toBe('true')
    expect(backToTop.getAttribute('tabindex')).toBe('-1')
  })

  it('进度环独立于回顶按钮：只读展示，不在按钮里', () => {
    render(<ReadingAside items={ITEMS} targetId="reading-root" actionRail={ACTION_RAIL} />)
    const column = desktopColumn()
    const backToTop = column.querySelector<HTMLButtonElement>('button')!
    const ring = document.querySelector('[data-reading-progress]') as HTMLElement

    // 进度读数存在，但挂在独立的展示元素上，不是回顶按钮的属性
    expect(ring).not.toBeNull()
    expect(ring.contains(backToTop)).toBe(false)
    expect(backToTop.getAttribute('data-reading-progress')).toBeNull()
    // 进度环自己不是按钮、没有点击行为
    expect(ring.closest('button')).toBeNull()
  })

  it('进度环与回顶入口各自唯一：进度只有这一份读数', () => {
    render(<ReadingAside items={ITEMS} targetId="reading-root" actionRail={ACTION_RAIL} />)

    expect(document.querySelectorAll('[data-reading-progress]').length).toBe(1)
  })

  it('侧栏 sticky 容器不设 min-height（无目录短文仍可跟随）', () => {
    render(<ReadingAside items={ITEMS} targetId="reading-root" actionRail={ACTION_RAIL} />)
    const column = desktopColumn()
    const sticky = column.parentElement as HTMLElement

    expect(sticky.className).toContain('xl:sticky')
    expect(sticky.className).toContain('xl:top-28')
    expect(sticky.className).not.toMatch(/min-h/)
  })

  it('短正文没有目录时：侧栏仍留回顶与进度环（跟随不丢）', () => {
    render(<ReadingAside items={[ITEMS[0]]} targetId="reading-root" actionRail={ACTION_RAIL} />)

    expect(screen.queryByRole('navigation', { name: '本文目录' })).toBeNull()
    const column = desktopColumn()
    expect(column.querySelector('button')).not.toBeNull()
    expect(document.querySelector('[data-reading-progress]')).not.toBeNull()
  })

  it('赞赏入口由阅读辅助栏独立承载，不混入文章操作组', () => {
    render(
      <ReadingAside
        items={ITEMS}
        targetId="reading-root"
        actionRail={ACTION_RAIL}
        donate={DONATE}
      />,
    )
    const group = screen.getAllByRole('group', { name: '文章操作' })[0]!
    const donate = screen.getAllByRole('button', { name: '赞赏' })[0]!

    expect(group.contains(donate)).toBe(false)
  })

  it('回到顶部是操作组之外的次级操作', () => {
    render(<ReadingAside items={ITEMS} targetId="reading-root" actionRail={ACTION_RAIL} />)
    const group = screen.getAllByRole('group', { name: '文章操作' })[0]!
    // 侧栏回顶在顶部时是隐藏态，从 column 里取；移动端那份常驻
    const column = desktopColumn()
    const backToTop = column.querySelector<HTMLButtonElement>('button')!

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
      expect(screen.getAllByRole('group', { name: '文章操作' }).length).toBeGreaterThanOrEqual(2)
    })
    // 侧栏内只剩移动端文末那一份操作组；桌面操作簇只有一份，在 body 的 portal 层
    // 触底变横是同一簇原地旋转（Shiro 同款），不再另渲染一份横排
    expect(aside.querySelectorAll('[role="group"]').length).toBe(1)
  })
})
