// @vitest-environment jsdom
/**
 * emoji 面板
 *
 * 钉住换掉表情库的原因：打开面板时只按 Unicode 版本抽测字体支持，
 * 不逐个画 emoji（那样会把主线程卡住几秒）。
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EMOJI_BY_VERSION, EMOJI_GROUPS } from '@/lib/content/emoji'

const all = EMOJI_GROUPS.flatMap((group) => group.emojis.split(' '))

/** 假画布：`missing` 里的字符像缺字方块一样跟着 fillStyle 变色，`split` 里的比普通表情宽 */
function mockCanvas({ missing = [], split = [] }: { missing?: string[]; split?: string[] } = {}) {
  let drawn = ''
  const context = {
    fillStyle: '',
    font: '',
    textBaseline: '',
    clearRect: vi.fn(),
    measureText: (text: string) => ({ width: split.includes(text) ? 40 : 20 }),
    fillText: vi.fn((text: string) => {
      drawn = text
    }),
    getImageData: () => ({
      data: missing.includes(drawn) ? [context.fillStyle === 'blue' ? 1 : 2] : [9],
    }),
  }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as RenderingContext,
  )
  return context
}

/** 支持情况按会话缓存在模块里，每个用例取一份新的模块 */
async function mount() {
  vi.resetModules()
  const { CommentEmojiPicker } = await import('@/features/comments/components/emoji-picker')
  const onEmojiSelect = vi.fn()
  const view = render(<CommentEmojiPicker onEmojiSelect={onEmojiSelect} />)
  const items = [...view.container.querySelectorAll<HTMLButtonElement>('.comment-emoji__item')]
  return { onEmojiSelect, items, labels: items.map((item) => item.textContent) }
}

beforeEach(() => {
  mockCanvas()
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('emoji 数据', () => {
  it('没有重复项（同时用作 React key）', () => {
    expect(new Set(all).size).toBe(all.length)
  })

  it('按版本列出的 emoji 都在分组里，抽测代表属于自己那一版', () => {
    const known = new Set(all)
    for (const { probe, emojis } of EMOJI_BY_VERSION) {
      const list = emojis.split(' ')
      expect(list).toContain(probe)
      expect(list.filter((emoji) => !known.has(emoji))).toEqual([])
    }
  })
})

describe('emoji 面板', () => {
  it('系统都支持时全部列出，且只抽测每个版本一个', async () => {
    const context = mockCanvas()
    const { labels } = await mount()
    expect(labels).toEqual(all)
    expect(context.fillText.mock.calls.length).toBeLessThanOrEqual(EMOJI_BY_VERSION.length * 2)
  })

  it('缺字或拆成几个字形的版本整批隐藏，其它版本不受影响', async () => {
    const [first, ...rest] = EMOJI_BY_VERSION
    const last = rest[rest.length - 1]!
    mockCanvas({ missing: [last.probe], split: [first!.probe] })
    const { labels } = await mount()
    const hidden = new Set([...first!.emojis.split(' '), ...last.emojis.split(' ')])
    expect(labels).toEqual(all.filter((emoji) => !hidden.has(emoji)))
  })

  it('拿不到画布时全部显示', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    expect((await mount()).labels).toEqual(all)
  })

  it('点击回调选中的 emoji；点在标题上不触发', async () => {
    const { onEmojiSelect, items } = await mount()
    fireEvent.click(screen.getByText('表情与情绪'))
    expect(onEmojiSelect).not.toHaveBeenCalled()
    fireEvent.click(items[3]!)
    expect(onEmojiSelect).toHaveBeenCalledExactlyOnceWith(all[3])
  })

  it('整个面板只有一个 Tab 位，方向键移动后跟着走', async () => {
    const { items } = await mount()
    const tabbable = () => items.filter((item) => item.tabIndex === 0)
    expect(tabbable()).toEqual([items[0]])

    items[0]!.focus()
    fireEvent.keyDown(items[0]!, { key: 'ArrowRight' })
    expect(document.activeElement).toBe(items[1])
    fireEvent.keyDown(items[1]!, { key: 'ArrowRight' })
    fireEvent.keyDown(items[2]!, { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(items[1])
    expect(tabbable()).toEqual([items[1]])
  })

  it('只先渲染第一组，其余滚到附近再挂载', async () => {
    const observed = new Map<Element, (near: boolean) => void>()
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
        observe(node: Element) {
          observed.set(node, (near) => this.callback([{ isIntersecting: near }]))
        }
        disconnect() {}
      },
    )
    const count = (index: number) => EMOJI_GROUPS[index]!.emojis.split(' ').length
    const { items } = await mount()
    expect(items).toHaveLength(count(0))
    expect(observed.size).toBe(EMOJI_GROUPS.length - 1)

    const second = screen.getByRole('region', { name: '人物与身体' })
    act(() => observed.get(second)!(false))
    expect(second.querySelectorAll('button')).toHaveLength(0)
    act(() => observed.get(second)!(true))
    expect(second.querySelectorAll('button')).toHaveLength(count(1))
  })
})
