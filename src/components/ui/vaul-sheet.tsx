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
import {
  canStartDrag,
  DRAG_START_SLOP,
  type DragSample,
  exitMotion,
  FLING_MIN_DISTANCE,
  FLING_TO_TOP_VELOCITY,
  FLING_VELOCITY,
  measureVelocity,
  settleMotion,
  type SheetMotion,
  shouldDismiss,
  VELOCITY_WINDOW_MS,
} from './sheet-gesture'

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
  /**
   * 展开优先（Material 3 底部抽屉的嵌套滚动）：多档位且未到最高档时，
   * 内容区不滚动，上滑先把托盘拉高；到最高档后内容才开始滚，内容滚回
   * 顶部再下拉则降档 / 收起。适合「打开时只露一部分、要读再拉满」的长内容
   * （AI 精读）。导航抽屉不开：它的子菜单需要在任意档位都能直接滚。
   */
  expandBeforeScroll?: boolean
  /** 面板外部需要一并渲染进 Portal 的节点（如全屏遮罩 scrim） */
  portalOverlay?: ReactNode
  children: ReactNode
}

/*
 * ── 手势层（Folio 自有，vaul 的拖拽已整体禁用）────────────────────────
 *
 * vaul 的关闭判定（按高度比例 + 全程平均速度）与产品约定不一致，且它的
 * onRelease 是事后通知、无法拦截——两套判定并存必然出现「vaul 先回弹、
 * 业务再补关」的双阶段动画。
 *
 * 所以：`handleOnly` + 不渲染 `Drawer.Handle`，vaul 的拖拽起点永不建立。
 * 拖动、回弹、吸附、退出动画全部由下面的手势层负责，阈值与测速统一来自
 * `sheet-gesture.ts`。vaul 保留的只有弹层基础设施：Dialog 语义、Portal、
 * Esc、焦点圈定、遮罩与滚动锁、入场/退场的 data-state 动画。
 *
 * 起拖分两步（详见 sheet-gesture.ts）：按下记「候选」，越过 slop 再按方向
 * 与区域认领。认领规则：
 *
 *   区域                           向下              向上
 *   顶部拖动区 data-sheet-drag-zone  拖动/收起         拉高（多档位）
 *   展开优先模式、未到最高档的内容区   降档/收起         拉高（MD3 抽屉）
 *   滚动区，按下时已在顶部            拖动/收起         交还滚动
 *   滚动区，按下时不在顶部            —（按下时就不成为候选，归滚动）
 *   非滚动区的其它位置               拖动/收起         —
 */

/*
 * ── 诊断开关（排查「小米上拖拽拉伸」的 A/B 实验用，定位后可删）──────
 *
 * URL 参数控制，不改代码就能在真机切换：
 *   ?noSheetGesture  禁用 Folio 拖拽手势（实验 C：手势 vs 浏览器仲裁）
 *   ?noSheetScroll   禁用托盘内部滚动（实验 B：滚动容器 vs 手势）
 */
function diagnosticFlags(): { noGesture: boolean; noScroll: boolean } {
  if (typeof window === 'undefined') return { noGesture: false, noScroll: false }
  const params = new URLSearchParams(window.location.search)
  return {
    noGesture: params.has('noSheetGesture'),
    noScroll: params.has('noSheetScroll'),
  }
}

/** 拉过最高档后面板只跟手指的四分之一 */
const OVERDRAG_FOLLOW = 0.25

interface DragState {
  /** pending：只是候选，未越过 slop；active：已认领，面板跟手 */
  phase: 'pending' | 'active'
  startX: number
  startY: number
  dy: number
  samples: DragSample[]
  lastMoveT: number
  /** 是否从顶部拖动区发起（拖动区允许向上拉高） */
  fromZone: boolean
  /** 是否处于「展开优先」：内容区上下拖都归面板（未到最高档） */
  expandable: boolean
  /** 触点所在的滚动容器（认领后临时阻断它的原生滚动） */
  scroller: HTMLElement | null
  /** 认领那一刻面板的位移：在回弹途中抓住时不为 0 */
  startDy: number
  /** 认领那一刻面板的像素高度 */
  startHeight: number
  /** 拖拽过程中的实时高度（仅多高度模式下使用） */
  currentHeight: number
}

/**
 * 按下这一刻能否成为候选；能则返回区域信息。
 *
 * 滚动区里**按下时没在顶部**的直接归滚动、不成候选：等移动时再判，浏览器
 * 已经按 `pan-y` 把内容滚起来，pointermove 的 dy 只剩残差（实测只能回弹）。
 * 在顶部时成为候选，向下的那一下由 document 上的 touchmove 拦截抢在浏览器
 * 之前（见下方 effect）。
 */
function dragCandidate(
  target: HTMLElement,
  panel: HTMLElement,
  expandable: boolean,
): { fromZone: boolean; scroller: HTMLElement | null } | null {
  if (!canStartDrag(target)) return null

  const zone = target.closest<HTMLElement>('[data-sheet-drag-zone]')
  if (zone && panel.contains(zone)) return { fromZone: true, scroller: null }

  const found = target.closest<HTMLElement>('[data-sheet-scroll]')
  const scroller = found && panel.contains(found) ? found : null
  if (scroller && scroller.scrollTop > 0 && !expandable) return null

  return { fromZone: false, scroller }
}

/** 面板此刻**看上去**的纵向位移：进行中的动画也算在内 */
function visualOffset(panel: HTMLElement): number {
  if (typeof DOMMatrixReadOnly === 'undefined') return 0
  const { transform } = getComputedStyle(panel)
  return transform && transform !== 'none' ? new DOMMatrixReadOnly(transform).m42 : 0
}

/** WAAPI 不受 globals.css 的减弱动效兜底约束，要自己判断 */
function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** 按采样播放一段位移或高度；没有可播的（已到位 / 减弱动效 / 老环境）返回 null */
function playMotion(
  panel: HTMLElement,
  property: 'transform' | 'height',
  { positions, duration }: SheetMotion,
  fill: FillMode = 'none',
): Animation | null {
  if (duration === 0 || typeof panel.animate !== 'function' || prefersReducedMotion()) return null
  return panel.animate(
    positions.map((position) => {
      const px = `${position.toFixed(2)}px`
      return property === 'height' ? { height: px } : { transform: `translate3d(0, ${px}, 0)` }
    }),
    { duration, easing: 'linear', fill },
  )
}

/**
 * 把面板节点转交给调用方的 ref（函数 ref 或对象 ref 都支持）。
 *
 * 写在组件外：在组件体内直接给 prop 的 `.current` 赋值会被 React Compiler
 * 的不可变检查拦下（props 视为只读）；转交 ref 本来就是 ref 的约定用法，
 * 放进普通函数里语义清楚，也不让组件看起来在「改 props」。
 */
function assignRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') {
    ref(value)
    return
  }
  if (ref && typeof ref === 'object') {
    ;(ref as React.RefObject<T | null>).current = value
  }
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
  expandBeforeScroll = false,
  portalOverlay,
  children,
}: VaulSheetProps) {
  const dragRef = useRef<DragState | null>(null)
  const draggedRef = useRef(false)
  const exitAnimRef = useRef<Animation | null>(null)
  const settleAnimRef = useRef<Animation | null>(null)
  const snapIndexRef = useRef(defaultSnapIndex)
  const diag = diagnosticFlags()

  const contentRef = useRef<HTMLDivElement | null>(null)
  const hasSnaps = Boolean(snapPoints && snapPoints.length > 0)

  const getViewportHeight = useCallback(() => {
    if (typeof window === 'undefined') return 800
    return window.innerHeight || document.documentElement.clientHeight || 800
  }, [])

  /**
   * 记录当前档位，并同步「展开优先」标记：
   * 未到最高档时内容区不滚（CSS 按 `data-sheet-expandable` 关掉滚动），
   * 上滑先把托盘拉满；回落到低档时把滚动区归零，下次展开从头读起。
   */
  const setSnapIndex = useCallback(
    (panel: HTMLDivElement, index: number) => {
      snapIndexRef.current = index
      if (!expandBeforeScroll || !snapPoints || snapPoints.length < 2) return
      const expandable = index < snapPoints.length - 1
      if (expandable) {
        panel.dataset.sheetExpandable = 'true'
        for (const scroller of panel.querySelectorAll<HTMLElement>('[data-sheet-scroll]')) {
          scroller.scrollTop = 0
        }
      } else {
        delete panel.dataset.sheetExpandable
      }
    },
    [expandBeforeScroll, snapPoints],
  )

  const applySnapHeight = useCallback(
    (panel: HTMLDivElement, index: number) => {
      if (!snapPoints || snapPoints.length === 0) return
      const clamped = Math.min(Math.max(0, index), snapPoints.length - 1)
      setSnapIndex(panel, clamped)
      const px = Math.round(snapPoints[clamped]! * getViewportHeight())
      panel.style.height = `${px}px`
    },
    [snapPoints, getViewportHeight, setSnapIndex],
  )

  /** 松手后停靠：位移回零（回弹）或高度到档（吸附），都接着松手速度走 */
  const settle = useCallback(
    (
      panel: HTMLDivElement,
      property: 'transform' | 'height',
      from: number,
      to: number,
      velocity: number,
    ) => {
      settleAnimRef.current?.cancel()
      settleAnimRef.current = playMotion(panel, property, settleMotion(from, to, velocity))
    },
    [],
  )

  /** 动画吸附到某一档（滚轮展开、松手吸附共用）；`velocity` 是高度的变化速度 */
  const settleToSnap = useCallback(
    (panel: HTMLDivElement, index: number, fromHeight: number, velocity = 0) => {
      if (!snapPoints || snapPoints.length === 0) return
      const clamped = Math.min(Math.max(0, index), snapPoints.length - 1)
      const target = Math.round(snapPoints[clamped]! * getViewportHeight())
      setSnapIndex(panel, clamped)
      panel.style.height = `${target}px`
      settle(panel, 'height', fromHeight, target, velocity)
    },
    [snapPoints, getViewportHeight, setSnapIndex, settle],
  )

  /** 从当前位移把面板送出视口，结束后通知关闭 */
  const animateExit = useCallback(
    (panel: HTMLDivElement, fromDy: number, velocity: number) => {
      const height = panel.getBoundingClientRect().height
      const exit = playMotion(panel, 'transform', exitMotion(fromDy, height, velocity), 'forwards')
      if (!exit) {
        onOpenChange(false)
        return
      }
      exitAnimRef.current = exit
      void exit.finished.then(
        () => onOpenChange(false),
        () => onOpenChange(false),
      )
    },
    [onOpenChange],
  )

  // 托盘重新打开时，清理上一次拖拽留下的内联位移并重置到初始吸附档位
  useEffect(() => {
    if (open) {
      draggedRef.current = false
      exitAnimRef.current?.cancel()
      exitAnimRef.current = null
      settleAnimRef.current?.cancel()
      settleAnimRef.current = null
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
   * 指针事件里没法阻止浏览器滚动，只有 touchmove 的 preventDefault 可以，
   * 且必须赶在浏览器开始滚动之前（第一下 touchmove 仍可取消）。所以候选
   * 阶段就要判断「这一下会不会归我们」：
   *   - 已认领 / 顶部拖动区 / 展开优先：一律拦；
   *   - 滚动区顶部的候选：只拦纵向为主且向下的移动，横滑、上滑照常交给浏览器。
   * 监听挂 document 而不是 panel：Portal 延迟挂载，effect 跑时面板可能还不在。
   */
  useEffect(() => {
    if (!open) return
    let startX = 0
    let startY = 0
    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0]
      if (!touch) return
      startX = touch.clientX
      startY = touch.clientY
    }
    const onMove = (event: TouchEvent) => {
      const drag = dragRef.current
      const touch = event.touches[0]
      if (!drag || !touch || !event.cancelable) return
      if (drag.phase === 'active' || drag.fromZone || drag.expandable) {
        event.preventDefault()
        return
      }
      const dx = touch.clientX - startX
      const dy = touch.clientY - startY
      if (dy > 0 && dy >= Math.abs(dx)) event.preventDefault()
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
      assignRef(panelRef, node)
    },
    [panelRef, open, snapPoints, defaultSnapIndex, applySnapHeight],
  )

  /** 结束一次拖拽：撤掉拖动标记与滚动阻断 */
  const releaseDrag = useCallback((panel: HTMLDivElement) => {
    delete panel.dataset.sheetDragging
    for (const scroller of panel.querySelectorAll<HTMLElement>('[data-sheet-drag-touch]')) {
      delete scroller.dataset.sheetDragTouch
    }
  }, [])

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      onBackdropDown?.(event)
      if (diag.noGesture) return
      if (event.pointerType === 'mouse' && event.button !== 0) return
      const panel = contentRef.current
      // 正在滑出：已经判定收起，不再接手
      if (!panel || exitAnimRef.current) return
      const expandable = panel.dataset.sheetExpandable === 'true'
      const candidate = dragCandidate(event.target as HTMLElement, panel, expandable)
      if (!candidate) return

      draggedRef.current = false
      // 只记候选：不抢指针、不改样式，轻点照常是点击
      dragRef.current = {
        phase: 'pending',
        startX: event.clientX,
        startY: event.clientY,
        dy: 0,
        samples: [{ t: event.timeStamp, y: event.clientY }],
        lastMoveT: event.timeStamp,
        fromZone: candidate.fromZone,
        expandable,
        scroller: candidate.scroller,
        // 认领时再量：停靠动画可能还在跑，轻点也不该打断它
        startDy: 0,
        startHeight: 0,
        currentHeight: 0,
      }
    },
    [onBackdropDown, diag.noGesture],
  )

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const panel = contentRef.current
      const drag = dragRef.current
      if (!panel || !drag) return

      if (drag.phase === 'pending') {
        const dx = event.clientX - drag.startX
        const dy = event.clientY - drag.startY
        if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG_START_SLOP) return
        // 横向为主：不是拖托盘（表格 / 代码块 / tab 横滑）
        if (Math.abs(dx) > Math.abs(dy)) {
          dragRef.current = null
          return
        }
        // 向上只有两种情况归面板：顶部拖动区（多档位拉高）与展开优先
        const claim = dy > 0 || ((drag.fromZone || drag.expandable) && hasSnaps)
        if (!claim) {
          dragRef.current = null
          return
        }
        // 认领：从这一点起算位移，面板不会突然跳 slop 那一截
        drag.phase = 'active'
        drag.startY = event.clientY
        drag.samples = [{ t: event.timeStamp, y: event.clientY }]
        drag.lastMoveT = event.timeStamp
        // 从面板此刻看上去的位置接手，回弹 / 吸附途中抓住也不跳
        const rectHeight = panel.getBoundingClientRect().height
        const snapIndex = Math.min(Math.max(0, snapIndexRef.current), (snapPoints?.length ?? 1) - 1)
        drag.startHeight =
          rectHeight > 0 ? rectHeight : (snapPoints?.[snapIndex] ?? 0) * getViewportHeight()
        drag.currentHeight = drag.startHeight
        drag.startDy = Math.max(0, visualOffset(panel))
        drag.dy = drag.startDy
        settleAnimRef.current?.cancel()
        settleAnimRef.current = null
        if (hasSnaps) panel.style.height = `${drag.startHeight}px`
        panel.style.setProperty('transform', `translate3d(0, ${drag.startDy}px, 0)`, 'important')
        draggedRef.current = true
        // 让补发的 click（链接 / 按钮 / 把手）知道这次是拖拽，不当点按执行
        panel.dataset.sheetDragged = 'true'
        panel.dataset.sheetDragging = 'true'
        if (drag.scroller) drag.scroller.dataset.sheetDragTouch = 'none'
        try {
          event.currentTarget.setPointerCapture(event.pointerId)
        } catch {
          // 指针已失效（如 pointercancel 竞态）：不捕获也能跟手，只是出界会丢事件
        }
        return
      }

      const rawDy = event.clientY - drag.startY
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
        const rawHeight = drag.startHeight - drag.startDy - rawDy

        if (rawHeight >= minSnapPx) {
          // 超过最高档时加轻度阻尼，松手后平滑回落到最高档
          const nextHeight =
            rawHeight <= maxSnapPx
              ? Math.round(rawHeight)
              : maxSnapPx + Math.round((rawHeight - maxSnapPx) * OVERDRAG_FOLLOW)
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

      const dy = Math.max(0, drag.startDy + rawDy)
      drag.dy = dy
      panel.style.setProperty('transform', `translate3d(0, ${dy}px, 0)`, 'important')
    },
    [snapPoints, hasSnaps, getViewportHeight],
  )

  const onPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const panel = contentRef.current
      const drag = dragRef.current
      dragRef.current = null
      if (!panel || !drag) return
      // 候选没被认领：这就是一次点按，什么都不做，让 click 照常发生
      if (drag.phase === 'pending') return

      releaseDrag(panel)
      // `sheetDragged` / draggedRef 是给补发 click 的判定：click 紧跟 pointerup
      // （同一任务内派发），下一个宏任务它已处理完；在空白处松手没有 click，
      // 靠这里兜底清掉，别让下次真点按被误挡
      window.setTimeout(() => {
        draggedRef.current = false
        if (contentRef.current === panel) delete panel.dataset.sheetDragged
      }, 0)

      const { dy } = drag
      const velocity = measureVelocity(drag.samples, drag.lastMoveT, event.timeStamp)
      panel.style.removeProperty('transform')

      if (snapPoints && snapPoints.length > 0) {
        const vh = getViewportHeight()
        const snapHeights = snapPoints.map((ratio) => Math.round(ratio * vh))

        // 情况 A：拖到了最低档以下，按收起阈值决定收起或回弹到最低档
        if (dy > 0) {
          if (shouldDismiss(dy, velocity, snapHeights[0]!)) {
            animateExit(panel, dy, velocity)
            return
          }
          setSnapIndex(panel, 0)
          settle(panel, 'transform', dy, 0, velocity)
          return
        }

        // 情况 B：在档位区间内松手，根据速度与最近距离吸附到预设高度
        const rawDy = event.clientY - drag.startY
        const currentHeight = drag.currentHeight || drag.startHeight
        let nextIndex = snapIndexRef.current

        if (velocity < -FLING_VELOCITY && rawDy < -FLING_MIN_DISTANCE) {
          // 向上轻甩：跳到更高的档位（速度很快直接到顶）
          nextIndex =
            Math.abs(velocity) > FLING_TO_TOP_VELOCITY
              ? snapHeights.length - 1
              : Math.min(snapHeights.length - 1, snapIndexRef.current + 1)
        } else if (velocity > FLING_VELOCITY && rawDy > FLING_MIN_DISTANCE) {
          // 向下轻甩：降一档。最低档上的轻甩不再直接收起——那会让「在顶部
          // 顺手往下一划」就关掉托盘；要收起得拖出最低档（走情况 A）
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

        // 手指向下 = 高度变小；超过最高档时面板只跟了四分之一，速度同样打折
        const follow = currentHeight > snapHeights[snapHeights.length - 1]! ? OVERDRAG_FOLLOW : 1
        settleToSnap(panel, nextIndex, currentHeight, -velocity * follow)
        return
      }

      if (dy <= 0) return

      if (shouldDismiss(dy, velocity, drag.startHeight)) {
        animateExit(panel, dy, velocity)
        return
      }

      // 没到任一条件：回弹
      settle(panel, 'transform', dy, 0, velocity)
    },
    [snapPoints, getViewportHeight, releaseDrag, animateExit, setSnapIndex, settle, settleToSnap],
  )

  /**
   * 拖拽后吞掉补发的 click（捕获阶段，赶在链接 / 折叠头 / 按钮之前）：
   * 拖过一条链接不会跳转，拖过折叠头不会展开。
   */
  const onClickCapture = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (!draggedRef.current) return
    event.preventDefault()
    event.stopPropagation()
  }, [])

  /**
   * 展开优先模式下的滚轮：未到最高档时内容不滚，向下滚轮先把托盘拉满
   * （窄窗口的桌面浏览器、外接鼠标的平板）。
   */
  const onWheel = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      const panel = contentRef.current
      if (!panel || !snapPoints || panel.dataset.sheetExpandable !== 'true') return
      if (event.deltaY <= 0) return
      settleToSnap(panel, snapPoints.length - 1, Math.round(panel.getBoundingClientRect().height))
    },
    [snapPoints, settleToSnap],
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
        onClickCapture={onClickCapture}
        onWheel={onWheel}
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
