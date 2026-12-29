'use client'

import { Drawer } from 'vaul'
import * as RadixDialog from '@radix-ui/react-dialog'
import type React from 'react'
import {
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useRef,
} from 'react'

import { cn } from '@/lib/utils/cn'

export interface VaulSheetProps {
  /**
   * 托盘身份：决定垫在哪一层、和谁共用一套形态。
   *
   *   - `donate` 模态层级（--z-modal）：赞赏托盘、评论选择器
   *   - `dialog` 二级窗口档：内容上限 90dvh（比赞赏/选择器更高）
   *   - `nav`    导航抽屉：垫在底部胶囊之下（--z-base），非模态
   */
  variant: 'donate' | 'dialog' | 'nav'
  /** 打开状态：Vaul 的开关由外部 React 状态驱动 */
  open: boolean
  /** 状态变化回调（拖动收起 / 点遮罩 / Esc 都会触发） */
  onOpenChange: (open: boolean) => void
  /**
   * 模态性：
   *   - `true`  遮罩拦截背景交互、锁背景滚动（赞赏托盘 / modal 形态的二级窗口）
   *   - `false` 不拦截背景（floating 形态：订阅是能继续滚页面的轻浮层）
   */
  modal?: boolean
  /** 追加的业务类名（如 `.comment-composer__picker-sheet`） */
  className?: string
  /** 面板节点的 id：触发器 aria-controls 与测试定位的锚点 */
  id?: string
  /**
   * Portal 挂载点：默认挂 body。导航抽屉必须挂回 header 内部——
   * `.site-shell` 是一个 stacking context，「托盘最底 → 遮罩垫中 →
   * 胶囊压顶」的层次只在同一容器里成立；挂到 body 会整块盖住胶囊。
   */
  container?: React.RefObject<HTMLElement | null> | HTMLElement | null
  /** 面板节点 ref：焦点管理与查询由调用方持有 */
  panelRef?: Ref<HTMLDivElement>
  /**
   * 「托盘自身即关闭面」：按下面板空白处收起。
   *
   * 赞赏托盘原本就是这个行为（面板上的 `onMouseDown` 判 target）。判断交给
   * 调用方，由它决定「空白」指哪块，底座不替业务假设。
   */
  onBackdropDown?: (
    event: React.PointerEvent<HTMLDivElement> | React.MouseEvent<HTMLDivElement>,
  ) => void
  /**
   * 可选的多高度吸附档位（视口高度比例 0~1，升序排列，如 `[0.48, 0.72, 0.9]`）。
   * 传入后用户可通过拖动顶部把手实时调整抽屉高度，松手后自动吸附到对应档位；
   * 从最低档继续向下拖过阈值或轻甩则收起。
   */
  snapPoints?: readonly number[]
  /** 多高度模式下的初始档位索引（默认为 0） */
  defaultSnapIndex?: number
  /** 面板外部需要一并渲染进 Portal 的节点（如全屏遮罩 scrim） */
  portalOverlay?: ReactNode
  children: ReactNode
}

/*
 * ── 手势层（Folio 自有，vaul 的拖拽已整体禁用）────────────────────────
 *
 * vaul 的关闭判定（`dy >= height * closeThreshold` 或全程平均速度 > 0.4）
 * 与产品约定（固定 96px、最近 100ms 窗口速度 > 0.5 且 dy > 24）不一致，
 * 且它的 onRelease 是事后通知，判定无法拦截——两套判定并存必然出现
 * 「vaul 先回弹、业务再补关」的双阶段动画。
 *
 * 所以：`handleOnly` + 不渲染 `Drawer.Handle`，vaul 的拖拽起点永不建立
 * （Content 的 onPointerDown/onPointerMove 第一行就 return，onRelease 因
 * isDragging 恒为 false 空转——dist/index.mjs 1471/1490/1223 行）。拖动、
 * 回弹、退出动画全部由下面的手势层负责，判定只有一套：
 *
 *     dy > 96 || (velocity > 0.5 && dy > 24)
 *
 * vaul 保留的只有弹层基础设施：Dialog 语义、Portal、Esc、焦点圈定、
 * 遮罩与滚动锁、入场/退场的 data-state 动画。
 */
const DISMISS_THRESHOLD = 96
/** 甩出速度阈值：px/ms，向下为正（0.5 ≈ 500 px/s，明显有意的轻甩） */
const FLING_VELOCITY = 0.5

/*
 * ── 诊断开关（排查「小米上拖拽拉伸」的 A/B 实验用，定位后可删）──────
 *
 * URL 参数控制，不改代码就能在真机切换：
 *   ?noSheetGesture  禁用 Folio 拖拽手势（实验 C：手势 vs 浏览器仲裁）
 *   ?noSheetScroll   禁用托盘内部滚动（实验 B：滚动容器 vs 手势）
 * 两个都开 = 实验 D 的变体（托盘开着但既不能拖也不能滚）。
 */
function diagnosticFlags(): { noGesture: boolean; noScroll: boolean } {
  if (typeof window === 'undefined') return { noGesture: false, noScroll: false }
  const params = new URLSearchParams(window.location.search)
  return {
    noGesture: params.has('noSheetGesture'),
    noScroll: params.has('noSheetScroll'),
  }
}
/** 速度判定的最小位移：点击时指针抖动几像素也会被算成高速，要求至少 24px */
const FLING_MIN_DISTANCE = 24
/** 速度采样窗口：只看最近 100ms，不看整段拖拽 */
const VELOCITY_WINDOW_MS = 100
/** 松手前手指停住超过这个时长，速度按 0 算 */
const STALL_MS = 80
/** 判定为拖拽意图的最小位移：低于它是点按/抖动 */
const DRAG_START_SLOP = 8
const SPRING_BACK_MS = 220
const SNAP_SETTLE_MS = 240
const EXIT_MS = 180
/** 甩出去的收起更快：手指已经给了速度，再按 180ms 收会慢半拍 */
const FLING_EXIT_MS = 120

interface DragSample {
  t: number
  y: number
}

interface DragState {
  startY: number
  dy: number
  samples: DragSample[]
  lastMoveT: number
  /** 触点元素：指针捕获与滚动阻断沿它定位 */
  target: HTMLElement
  /** 是否从顶部拖动区发起（拖动区允许向上拉高，内容区仅允许在到顶时向下拖） */
  fromZone: boolean
  /** 拖拽开始时面板的像素高度（仅多高度模式下使用） */
  startHeight: number
  /** 拖拽过程中的实时高度（仅多高度模式下使用） */
  currentHeight: number
}

/**
 * 松手时的速度（px/ms，向下为正）。
 *
 * 只取最近 `VELOCITY_WINDOW_MS` 内的首尾两个采样点，窗口里凑不出两点就算 0。
 * 采样点只来自 move（down 那一下算起点）：松手事件自己的位置不参与——
 * 手指停住时它和最后一个 move 重合，混进来会把窗口拉短、把速度稀释成 0。
 */
function measureVelocity(drag: DragState, upT: number): number {
  if (upT - drag.lastMoveT > STALL_MS) return 0

  const samples = drag.samples
  const last = samples[samples.length - 1]
  if (!last) return 0

  const first = samples.find((sample) => last.t - sample.t <= VELOCITY_WINDOW_MS)
  if (!first || first === last) return 0

  const dt = last.t - first.t
  if (dt <= 0) return 0

  return (last.y - first.y) / dt
}

/**
 * 手势启动资格：这块被按下的区域允不允许发起「拖动关闭」。
 *
 * 归属在**按下那一刻**定（vaul `shouldDrag` 的同款语义），不推迟到移动
 * 时——推迟会让浏览器先按 `pan-y` 把内容滚起来，pointermove 的 dy 变成
 * 「手指位移减内容滚动」的残差，永远到不了阈值（实测：内容区只能回弹）。
 *
 *   - 把手、标题栏等顶部拖动区（`data-sheet-drag-zone`）：无条件允许。
 *   - 内容区：落在滚动容器（`data-sheet-scroll`）里时，**按下那一刻
 *     scrollTop 到顶（<= 0）才归手势**——到顶后浏览器没有可滚的余地，
 *     向下拖不与滚动冲突；没到顶归滚动，手势不启动。
 *   - 非滚动区的空白：直接可拖。
 *   - 交互控件（按钮/链接/输入框/文本域）一律不启动：点按不能借拖动
 *     误关。唯一例外是把手按钮自己——它既是点按关闭目标，也是拖拽起点
 *     （与 `sheet-handle.tsx` 的 native 手势同一条规则，两边必须一致）。
 *
 * 手势一旦接管，滚动容器的 `touch-action` 立刻改 `none`（`data-sheet-drag-touch`），
 * 原生滚动不再跟手吞 dy；松手撤掉，滚动照常。
 */
function dragTarget(event: ReactPointerEvent<HTMLElement>, panel: HTMLElement): HTMLElement | null {
  const target = event.target as HTMLElement
  // 交互控件不发起拖拽：否则 setPointerCapture 会抢走它们的 click，或点按误关
  const interactive = target.closest('button, a, input, select, textarea')
  if (interactive && !interactive.classList.contains('sheet-handle')) return null

  // 顶部拖动区：无条件可拖（把手/标题栏本身不滚动）
  const zone = target.closest<HTMLElement>('[data-sheet-drag-zone]')
  if (zone && panel.contains(zone)) return zone

  // 内容区：滚动容器里没到顶 → 归滚动，手势不启动
  const scroller = target.closest<HTMLElement>('[data-sheet-scroll]')
  if (scroller && panel.contains(scroller) && scroller.scrollTop > 0) return null

  return target
}

export function VaulSheet({
  variant,
  open,
  onOpenChange,
  modal = true,
  className,
  id,
  container,
  panelRef,
  onBackdropDown,
  snapPoints,
  defaultSnapIndex = 0,
  portalOverlay,
  children,
}: VaulSheetProps) {
  const dragRef = useRef<DragState | null>(null)
  const draggedRef = useRef(false)
  const exitAnimRef = useRef<Animation | null>(null)
  const snapAnimRef = useRef<Animation | null>(null)
  const snapIndexRef = useRef(defaultSnapIndex)
  const diag = diagnosticFlags()

  const contentRef = useRef<HTMLDivElement | null>(null)

  const getViewportHeight = useCallback(() => {
    if (typeof window === 'undefined') return 800
    return window.innerHeight || document.documentElement.clientHeight || 800
  }, [])

  const applySnapHeight = useCallback(
    (panel: HTMLDivElement, index: number) => {
      if (!snapPoints || snapPoints.length === 0) return
      const clamped = Math.min(Math.max(0, index), snapPoints.length - 1)
      snapIndexRef.current = clamped
      const px = Math.round(snapPoints[clamped]! * getViewportHeight())
      panel.style.height = `${px}px`
    },
    [snapPoints, getViewportHeight],
  )

  // 托盘重新打开时，清理上一次拖拽留下的内联位移并重置到初始吸附档位
  useEffect(() => {
    if (open) {
      draggedRef.current = false
      exitAnimRef.current?.cancel()
      exitAnimRef.current = null
      snapAnimRef.current?.cancel()
      snapAnimRef.current = null
      const panel = contentRef.current
      if (panel) {
        panel.style.removeProperty('transform')
        if (snapPoints && snapPoints.length > 0) {
          applySnapHeight(panel, defaultSnapIndex)
        } else {
          panel.style.removeProperty('height')
        }
      }
    }
  }, [open, snapPoints, defaultSnapIndex, applySnapHeight])

  /*
   * 原生滚动的阻断（touchmove 层）——内容区拖拽在手机上能跑起来的关键。
   *
   * 监听挂 document 而不是 panel：Portal 延迟挂载，`open` 变 true 时 effect
   * 跑的那一刻 `contentRef.current` 还是 null，挂在 panel 上会漏挂。
   *   - 从顶部拖动区发起（fromZone）：向上/向下拖均阻断页面滚动（用于多高度拉伸）。
   *   - 从滚动区发起：仅向下移动（关闭方向）时让位，向上滑照常滚内容。
   */
  useEffect(() => {
    if (!open) return
    let lastY = 0
    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (touch) lastY = touch.pageY
    }
    const onMove = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!touch) return
      const y = touch.pageY
      const movedDown = y > lastY
      lastY = y
      const drag = dragRef.current
      if (drag && (drag.fromZone || movedDown) && event.cancelable) {
        event.preventDefault()
      }
    }
    document.addEventListener('touchstart', onStart, { passive: true })
    document.addEventListener('touchmove', onMove, { passive: false })
    return () => {
      document.removeEventListener('touchstart', onStart)
      document.removeEventListener('touchmove', onMove)
    }
  }, [open])

  const setPanelRef = useCallback(
    (node: HTMLDivElement | null) => {
      contentRef.current = node
      if (node && open && snapPoints && snapPoints.length > 0 && !node.style.height) {
        applySnapHeight(node, defaultSnapIndex)
      }
      if (typeof panelRef === 'function') panelRef(node)
      else if (panelRef && typeof panelRef === 'object') {
        ;(panelRef as React.RefObject<HTMLDivElement | null>).current = node
      }
    },
    [panelRef, open, snapPoints, defaultSnapIndex, applySnapHeight],
  )

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      onBackdropDown?.(event)
      // 诊断开关：禁用 Folio 拖拽手势（实验 C）
      if (diag.noGesture) return
      const panel = contentRef.current
      if (!panel) return
      const hit = dragTarget(event, panel)
      if (!hit) return
      exitAnimRef.current?.cancel()
      exitAnimRef.current = null
      snapAnimRef.current?.cancel()
      snapAnimRef.current = null
      draggedRef.current = false
      const fromZone = Boolean(hit.closest('[data-sheet-drag-zone]'))
      const rectHeight = Math.round(panel.getBoundingClientRect().height)
      const fallbackHeight =
        snapPoints && snapPoints.length > 0
          ? Math.round(
              snapPoints[Math.min(Math.max(0, snapIndexRef.current), snapPoints.length - 1)]! *
                getViewportHeight(),
            )
          : 0
      const startHeight = rectHeight > 0 ? rectHeight : fallbackHeight
      dragRef.current = {
        startY: event.clientY,
        dy: 0,
        samples: [{ t: event.timeStamp, y: event.clientY }],
        lastMoveT: event.timeStamp,
        target: hit,
        fromZone,
        startHeight,
        currentHeight: startHeight,
      }
      // 归属在按下这一刻定（dragTarget 已查 scrollTop）：手势接管就立刻
      // 压掉 vaul 的 transform 过渡、阻断滚动容器的原生触摸滚动——
      // 不能等移动时再改，浏览器那时已按 `pan-y` 把内容滚起来，dy 会被吞
      panel.dataset.sheetDragging = 'true'
      const scroller = hit.closest<HTMLElement>('[data-sheet-scroll]')
      if (scroller && panel.contains(scroller)) {
        scroller.dataset.sheetDragTouch = 'none'
      }
      event.currentTarget.setPointerCapture(event.pointerId)
    },
    [onBackdropDown, diag.noGesture, snapPoints, getViewportHeight],
  )

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const panel = contentRef.current
      const drag = dragRef.current
      if (!panel || !drag) return

      const rawDy = event.clientY - drag.startY

      // 内容区发起且用户向上滑：取消拖拽、交还浏览器原生滚动
      if (!drag.fromZone && rawDy < -DRAG_START_SLOP) {
        dragRef.current = null
        delete panel.dataset.sheetDragging
        for (const scroller of panel.querySelectorAll<HTMLElement>('[data-sheet-drag-touch]')) {
          delete scroller.dataset.sheetDragTouch
        }
        return
      }

      const t = event.timeStamp
      drag.lastMoveT = t
      drag.samples.push({ t, y: event.clientY })
      while (drag.samples.length > 2 && t - drag.samples[0].t > VELOCITY_WINDOW_MS) {
        drag.samples.shift()
      }

      if (snapPoints && snapPoints.length > 0) {
        const vh = getViewportHeight()
        const minSnapPx = Math.round(snapPoints[0]! * vh)
        const maxSnapPx = Math.round(snapPoints[snapPoints.length - 1]! * vh)
        const rawHeight = drag.startHeight - rawDy

        if (Math.abs(rawDy) > DRAG_START_SLOP) {
          draggedRef.current = true
          panel.dataset.sheetDragged = 'true'
        }

        if (rawHeight >= minSnapPx) {
          // 超过最高档时加轻度阻尼，松手后平滑回落到最高档
          const nextHeight =
            rawHeight <= maxSnapPx
              ? Math.round(rawHeight)
              : maxSnapPx + Math.round((rawHeight - maxSnapPx) * 0.25)
          drag.dy = 0
          drag.currentHeight = nextHeight
          panel.style.height = `${nextHeight}px`
          panel.style.setProperty('transform', 'translate3d(0, 0, 0)', 'important')
        } else {
          // 低于最低档时锁定最低高度并整体向下位移，进入关闭过渡区
          const dismissDy = Math.round(minSnapPx - rawHeight)
          drag.dy = dismissDy
          drag.currentHeight = minSnapPx
          panel.style.height = `${minSnapPx}px`
          panel.style.setProperty('transform', `translate3d(0, ${dismissDy}px, 0)`, 'important')
        }
        return
      }

      const dy = Math.max(0, rawDy)
      if (dy > DRAG_START_SLOP) {
        draggedRef.current = true
        // 让补发的 click（把手/按钮）知道这次是拖拽，不当点按执行
        panel.dataset.sheetDragged = 'true'
      }
      drag.dy = dy
      panel.style.setProperty('transform', `translate3d(0, ${dy}px, 0)`, 'important')
    },
    [snapPoints, getViewportHeight],
  )

  const onPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const panel = contentRef.current
      const drag = dragRef.current
      dragRef.current = null
      if (!panel) return
      delete panel.dataset.sheetDragging
      // 恢复滚动容器的 touch-action（手势期间被改成 none 阻断原生滚动）
      for (const scroller of panel.querySelectorAll<HTMLElement>('[data-sheet-drag-touch]')) {
        delete scroller.dataset.sheetDragTouch
      }
      // `sheetDragged` 是给补发 click 的判定标记：click 紧跟 pointerup
      // （同一任务内派发），下一帧它已经处理完；没有 click 的拖拽（在
      // 空白区松手）靠这个兜底清掉，别让下次真点按被误挡
      window.setTimeout(() => {
        if (contentRef.current === panel) delete panel.dataset.sheetDragged
      }, 0)
      if (!drag) return
      const { dy } = drag
      const velocity = measureVelocity(drag, event.timeStamp)
      panel.style.removeProperty('transform')

      if (snapPoints && snapPoints.length > 0) {
        const vh = getViewportHeight()
        const snapHeights = snapPoints.map((ratio) => Math.round(ratio * vh))

        // 情况 A：拖到了最低档以下，按关闭阈值或下滑速度决定收起或回弹到最低档
        if (dy > 0) {
          const isFlingDown = velocity > FLING_VELOCITY && dy > FLING_MIN_DISTANCE
          if (dy > DISMISS_THRESHOLD || isFlingDown) {
            if (typeof panel.animate === 'function') {
              const exit = panel.animate(
                [
                  { transform: `translate3d(0, ${dy}px, 0)` },
                  { transform: 'translate3d(0, 100%, 0)' },
                ],
                {
                  duration: isFlingDown ? FLING_EXIT_MS : EXIT_MS,
                  easing: 'ease-out',
                  fill: 'forwards',
                },
              )
              exitAnimRef.current = exit
              void exit.finished.then(
                () => onOpenChange(false),
                () => onOpenChange(false),
              )
            } else {
              onOpenChange(false)
            }
            return
          }
          snapIndexRef.current = 0
          if (typeof panel.animate === 'function') {
            panel.animate(
              [{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
              { duration: SPRING_BACK_MS, easing: 'ease-out' },
            )
          }
          return
        }

        // 情况 B：在档位区间内松手，根据速度与最近距离吸附到预设高度
        const rawDy = event.clientY - drag.startY
        const currentHeight = drag.currentHeight || drag.startHeight
        let nextIndex = snapIndexRef.current

        if (velocity < -FLING_VELOCITY && rawDy < -FLING_MIN_DISTANCE) {
          // 向上轻甩：跳到更高的档位（速度很快直接到顶）
          nextIndex =
            Math.abs(velocity) > 1.1
              ? snapHeights.length - 1
              : Math.min(snapHeights.length - 1, snapIndexRef.current + 1)
        } else if (velocity > FLING_VELOCITY && rawDy > FLING_MIN_DISTANCE) {
          // 向下轻甩：已在最低档则直接收起，否则降一档
          if (snapIndexRef.current === 0) {
            if (typeof panel.animate === 'function') {
              const exit = panel.animate(
                [{ transform: 'translate3d(0, 0, 0)' }, { transform: 'translate3d(0, 100%, 0)' }],
                { duration: FLING_EXIT_MS, easing: 'ease-out', fill: 'forwards' },
              )
              exitAnimRef.current = exit
              void exit.finished.then(
                () => onOpenChange(false),
                () => onOpenChange(false),
              )
            } else {
              onOpenChange(false)
            }
            return
          }
          nextIndex = Math.max(0, snapIndexRef.current - 1)
        } else {
          // 慢拖松手：结合轻微惯性投影找最近的档位
          const projected = currentHeight - velocity * 100
          let bestDist = Infinity
          snapHeights.forEach((h, idx) => {
            const dist = Math.abs(h - projected)
            if (dist < bestDist) {
              bestDist = dist
              nextIndex = idx
            }
          })
        }

        snapIndexRef.current = nextIndex
        const targetHeight = snapHeights[nextIndex]!
        panel.style.height = `${targetHeight}px`
        if (currentHeight !== targetHeight && typeof panel.animate === 'function') {
          snapAnimRef.current = panel.animate(
            [{ height: `${currentHeight}px` }, { height: `${targetHeight}px` }],
            { duration: SNAP_SETTLE_MS, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
          )
        }
        return
      }

      if (dy <= 0) return

      const isFling = velocity > FLING_VELOCITY && dy > FLING_MIN_DISTANCE

      if (dy > DISMISS_THRESHOLD || isFling) {
        if (typeof panel.animate === 'function') {
          const exit = panel.animate(
            [{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: 'translate3d(0, 100%, 0)' }],
            {
              duration: isFling ? FLING_EXIT_MS : EXIT_MS,
              easing: 'ease-out',
              fill: 'forwards',
            },
          )
          exitAnimRef.current = exit
          void exit.finished.then(
            () => onOpenChange(false),
            () => onOpenChange(false),
          )
        } else {
          onOpenChange(false)
        }
        return
      }

      // 没到任一条件：回弹
      if (typeof panel.animate === 'function') {
        panel.animate(
          [{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: 'translate3d(0, 0, 0)' }],
          { duration: SPRING_BACK_MS, easing: 'ease-out' },
        )
      }
    },
    [onOpenChange, snapPoints, getViewportHeight],
  )

  const panelClassName = cn(
    'bottom-sheet',
    'bottom-sheet--vaul',
    // 身份类名沿用原来的约定（`.bottom-sheet--donate` 等），
    // 测试与 CSS 都按它定位层级与形态
    variant === 'donate' && 'bottom-sheet--donate',
    variant === 'dialog' && 'bottom-sheet--dialog',
    variant === 'nav' && 'bottom-sheet--nav',
    className,
  )

  const gestureLayer =
    (
      /*
       * 手势层挂在面板 **内部**这一层：面板底座（vaul / radix）自己的
       * pointer 处理会短路或仲裁，handler 必须绕过它、挂在自己的 DOM 上。
       * 这一层铺满面板（absolute inset-0），事件先经过这里再冒泡到面板节点，
       * 两边互不干扰。
       */
      <div
        className={cn('sheet-gesture-layer', diag.noScroll && 'sheet-gesture-layer--no-scroll')}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onMouseDown={onBackdropDown}
      >
        {children}
      </div>
    )

  /*
   * nav（导航抽屉）走 Radix Dialog 而不是 vaul：vaul 1.1.2 的
   * `DialogPrimitive.Root` 不向下传 `modal`（dist/index.mjs 1341 只传
   * defaultOpen/onOpenChange/open），Radix 恒走 modal=true 默认分支——
   * 焦点陷阱 + aria-modal 把背景（菜单按钮）藏出无障碍树，非模态语义
   * 全丢。Radix 的 `modal={false}` 才走 NonModal 分支（不 trapped、
   * 不 aria-modal）。弹层基础设施（Portal/Esc/焦点/滚动锁）由 Radix 给，
   * 手势层与 vaul 路径完全同一套。
   */
  if (variant === 'nav') {
    // Radix Portal 的 container 只收 Element；RefObject 在这里解包。
    // header 挂载早于面板打开（open 由 header 内部状态驱动），首帧就能取到。
    const portalContainer =
      container instanceof HTMLElement ? container : (container?.current ?? undefined)
    return (
      <RadixDialog.Root open={open} onOpenChange={onOpenChange} modal={false}>
        <RadixDialog.Portal container={portalContainer}>
          {portalOverlay}
          <RadixDialog.Content
            ref={setPanelRef}
            id={id}
            className={panelClassName}
            onEscapeKeyDown={() => onOpenChange(false)}
          >
            {gestureLayer}
          </RadixDialog.Content>
        </RadixDialog.Portal>
      </RadixDialog.Root>
    )
  }

  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      direction="bottom"
      /*
       * vaul 的拖拽整体禁用（见文件头注释）：handleOnly 让 Content 的
       * pointerdown/move 直接短路；我们又不渲染 Drawer.Handle，
       * 于是拖拽起点不存在——它的 onRelease 空转，判定只剩我们这一套。
       */
      handleOnly
      dismissible
      modal={modal}
    >
      <Drawer.Portal>
        {portalOverlay}
        <Drawer.Content ref={setPanelRef} id={id} className={panelClassName}>
          {gestureLayer}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
