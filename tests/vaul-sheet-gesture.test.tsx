// @vitest-environment jsdom
/**
 * 托盘手势：候选 → 认领 两步起拖
 *
 * 钉住这次改动要解决的几件事：
 *   - 链接 / 折叠头上也能下拉收起（导航子菜单展开后不再只能从空白处拖）；
 *   - 轻点链接照常是点击，拖过链接不会跳转（补发 click 被吞掉）；
 *   - 横滑不拖托盘（精读里的表格、代码块）；
 *   - 滚动区没在顶部时归滚动；输入框不发起拖拽；
 *   - 收起阈值随托盘高度走，顺手一划不会关。
 */

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VaulSheet } from '@/components/ui/vaul-sheet'
import {
  DISMISS_MAX,
  DISMISS_MIN,
  dismissDistance,
  exitMotion,
  FLING_MIN_DISTANCE,
  settleMotion,
  shouldDismiss,
} from '@/components/ui/sheet-gesture'

interface PointerInit {
  clientX?: number
  clientY: number
  timeStamp: number
}

function pointer(type: string, { clientX = 100, clientY, timeStamp }: PointerInit): Event {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'clientX', { value: clientX })
  Object.defineProperty(event, 'clientY', { value: clientY })
  Object.defineProperty(event, 'pointerId', { value: 1 })
  Object.defineProperty(event, 'pointerType', { value: 'touch' })
  Object.defineProperty(event, 'button', { value: 0 })
  Object.defineProperty(event, 'timeStamp', { value: timeStamp })
  return event
}

function drag(target: HTMLElement, start: PointerInit, steps: PointerInit[], up: PointerInit) {
  fireEvent(target, pointer('pointerdown', start))
  for (const step of steps) fireEvent(target, pointer('pointermove', step))
  fireEvent(target, pointer('pointerup', up))
}

function setup() {
  const onOpenChange = vi.fn()
  const onLink = vi.fn((event: React.MouseEvent) => event.preventDefault())
  render(
    <VaulSheet variant="donate" open onOpenChange={onOpenChange}>
      <div data-sheet-scroll="" data-testid="scroller">
        <a href="#posts" onClick={onLink}>
          文章
        </a>
        <input aria-label="输入" />
      </div>
    </VaulSheet>,
  )
  return {
    onOpenChange,
    onLink,
    link: screen.getByRole('link', { name: '文章' }),
    input: screen.getByRole('textbox', { name: '输入' }),
    scroller: screen.getByTestId('scroller'),
  }
}

beforeEach(() => {
  Element.prototype.setPointerCapture = vi.fn()
  Element.prototype.releasePointerCapture = vi.fn()
  Element.prototype.hasPointerCapture = vi.fn(() => false)
  Element.prototype.animate = vi.fn(() => ({
    finished: Promise.resolve(),
    cancel: vi.fn(),
  })) as unknown as typeof Element.prototype.animate
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('判定函数', () => {
  it('收起距离 = 高度 25%，夹在上下限之间', () => {
    expect(dismissDistance(200)).toBe(DISMISS_MIN)
    expect(dismissDistance(520)).toBe(130)
    expect(dismissDistance(900)).toBe(DISMISS_MAX)
    expect(dismissDistance(0)).toBe(DISMISS_MIN)
  })

  it('轻甩必须有真实位移：快但只划了 30px 不收起', () => {
    expect(shouldDismiss(30, 2, 400)).toBe(false)
    expect(shouldDismiss(FLING_MIN_DISTANCE + 1, 0.8, 400)).toBe(true)
    expect(shouldDismiss(FLING_MIN_DISTANCE + 1, 0.5, 400)).toBe(false)
  })
})

describe('松手后的运动', () => {
  /** 头两个采样点之间的平均速度，px/ms */
  const launch = ({ positions }: { positions: number[] }) => (positions[1]! - positions[0]!) / 8

  it('接着松手速度起步：手停住就从静止起步，不突然窜出去', () => {
    expect(Math.abs(launch(settleMotion(100, 0, 0)))).toBeLessThan(0.25)
    expect(launch(settleMotion(100, 0, -1))).toBeCloseTo(-1, 0)
    expect(launch(exitMotion(100, 400, 0))).toBeLessThan(0.4)
    expect(launch(exitMotion(100, 400, 2))).toBeCloseTo(2, 0)
  })

  it.each([0, -0.5, -2, -8, 0.5])('回弹 / 吸附不越过终点（速度 %s），面板下不露缝', (velocity) => {
    for (const from of [2, 40, 300]) {
      const { positions } = settleMotion(from, 0, velocity)
      expect(Math.min(...positions)).toBeGreaterThanOrEqual(0)
      expect(positions.at(-1)).toBe(0)
    }
    // 反方向（托盘升档，高度变大）同样成立
    expect(Math.max(...settleMotion(400, 600, -velocity).positions)).toBe(600)
  })

  it('甩得越快收得越快', () => {
    const [slow, flick, hard] = [0, 0.8, 3].map((v) => exitMotion(120, 420, v).duration)
    expect(slow).toBeGreaterThan(flick!)
    expect(flick).toBeGreaterThan(hard!)
    expect(slow).toBeLessThan(260)
  })

  it('收起时一路向下：松手前往上带了一下也不先窜上去', () => {
    const { positions } = exitMotion(200, 420, -1.5)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
    expect(positions.at(-1)).toBe(420)
  })

  it('已经到位：没有动画', () => {
    expect(settleMotion(0, 0, 0).duration).toBe(0)
    expect(exitMotion(420, 420, 1).duration).toBe(0)
  })
})

describe('VaulSheet 起拖', () => {
  it('轻点链接：照常点击，不收起', () => {
    const { link, onLink, onOpenChange } = setup()
    fireEvent(link, pointer('pointerdown', { clientY: 300, timeStamp: 0 }))
    fireEvent(link, pointer('pointermove', { clientY: 304, timeStamp: 30 }))
    fireEvent(link, pointer('pointerup', { clientY: 304, timeStamp: 60 }))
    fireEvent.click(link)
    expect(onLink).toHaveBeenCalledTimes(1)
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('从链接上往下拖过阈值：收起，且补发的 click 被吞掉', async () => {
    const { link, onLink, onOpenChange } = setup()
    drag(
      link,
      { clientY: 300, timeStamp: 0 },
      [
        { clientY: 320, timeStamp: 100 },
        { clientY: 380, timeStamp: 300 },
        { clientY: 430, timeStamp: 500 },
      ],
      { clientY: 430, timeStamp: 520 },
    )
    fireEvent.click(link)
    expect(onLink).not.toHaveBeenCalled()
    await act(async () => {})
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('拖了但没到阈值：回弹，不收起', async () => {
    const { link, onOpenChange } = setup()
    drag(
      link,
      { clientY: 300, timeStamp: 0 },
      [
        { clientY: 330, timeStamp: 200 },
        { clientY: 370, timeStamp: 500 },
      ],
      { clientY: 370, timeStamp: 700 },
    )
    await act(async () => {})
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('横滑为主：不认领（表格 / 代码块横向滚动）', async () => {
    const { link, onOpenChange, onLink } = setup()
    drag(
      link,
      { clientX: 100, clientY: 300, timeStamp: 0 },
      [
        { clientX: 140, clientY: 312, timeStamp: 60 },
        { clientX: 260, clientY: 420, timeStamp: 200 },
      ],
      { clientX: 260, clientY: 420, timeStamp: 220 },
    )
    fireEvent.click(link)
    // 没认领：点击不被吞（浏览器自己会因位移取消 click，这里只验证手势层不插手）
    expect(onLink).toHaveBeenCalledTimes(1)
    await act(async () => {})
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('滚动区没在顶部：归滚动，不收起', async () => {
    const { link, scroller, onOpenChange } = setup()
    Object.defineProperty(scroller, 'scrollTop', { value: 40, configurable: true })
    drag(
      link,
      { clientY: 300, timeStamp: 0 },
      [
        { clientY: 360, timeStamp: 100 },
        { clientY: 460, timeStamp: 200 },
      ],
      { clientY: 460, timeStamp: 220 },
    )
    await act(async () => {})
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('输入框上按下：不发起拖拽', async () => {
    const { input, onOpenChange } = setup()
    drag(
      input,
      { clientY: 300, timeStamp: 0 },
      [
        { clientY: 360, timeStamp: 100 },
        { clientY: 460, timeStamp: 200 },
      ],
      { clientY: 460, timeStamp: 220 },
    )
    await act(async () => {})
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('回弹途中再抓住：从看上去的位置接手，并停掉回弹', async () => {
    const { link } = setup()
    const panel = link.closest<HTMLElement>('.bottom-sheet')!
    const animate = vi.mocked(Element.prototype.animate)
    const start = { clientY: 300, timeStamp: 0 }
    drag(
      link,
      start,
      [
        { clientY: 312, timeStamp: 100 },
        { clientY: 372, timeStamp: 400 },
      ],
      {
        clientY: 372,
        timeStamp: 600,
      },
    )
    const settling = animate.mock.results.at(-1)!.value as { cancel: ReturnType<typeof vi.fn> }

    // 此刻动画走到 35px；轻点不打断，越过起拖距离才接手
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        m42 = 35
      },
    )
    panel.style.transform = 'translateY(35px)'
    fireEvent(link, pointer('pointerdown', { clientY: 300, timeStamp: 700 }))
    expect(settling.cancel).not.toHaveBeenCalled()
    fireEvent(link, pointer('pointermove', { clientY: 312, timeStamp: 716 }))
    expect(settling.cancel).toHaveBeenCalled()
    expect(panel.style.transform).toBe('translate3d(0px, 35px, 0px)')
    fireEvent(link, pointer('pointermove', { clientY: 322, timeStamp: 732 }))
    expect(panel.style.transform).toBe('translate3d(0px, 45px, 0px)')
  })

  it('减弱动效：直接到位，不播动画', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    const { link, onOpenChange } = setup()
    drag(
      link,
      { clientY: 300, timeStamp: 0 },
      [
        { clientY: 312, timeStamp: 50 },
        { clientY: 372, timeStamp: 400 },
      ],
      {
        clientY: 372,
        timeStamp: 600,
      },
    )
    expect(Element.prototype.animate).not.toHaveBeenCalled()
    expect(onOpenChange).not.toHaveBeenCalled()
    drag(
      link,
      { clientY: 300, timeStamp: 700 },
      [
        { clientY: 312, timeStamp: 750 },
        { clientY: 480, timeStamp: 1100 },
      ],
      {
        clientY: 480,
        timeStamp: 1300,
      },
    )
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })
})
