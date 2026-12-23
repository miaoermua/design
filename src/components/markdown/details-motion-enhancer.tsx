'use client'

/**
 * 折叠块开合动画（渐进增强）
 *
 * 对齐 Shiro / Kami 的思路：它们把 `details` 标签渲染成 MDetails 组件，用
 * framer-motion 的 Collapse 在 `height: 0 ↔ auto` 之间补间（AnimatePresence +
 * 测高）。本站正文是服务端 HTML 字符串，不能替换成 React 组件，于是保留原生
 * `<details>` 语义，用同一套 JS 测高补间：
 *
 *   - 给正文挂 `data-details-motion="js"`，CSS 把 `::details-content` 的
 *     block-size 交给 `--details-block-size` 自定义属性
 *   - 点击 summary 时先量出内容高度，再写入像素值，让 `0 ↔ Npx` 两边都是
 *     数值再补间（不再依赖 `interpolate-size: allow-keywords` 的关键字插值）
 *   - 关闭动画结束后才真正移除 `open`，动画期间内容仍可见并被裁切
 *
 * 不改任何视觉：无 border / padding / 字号，只多展开、收起两段高度滑动。
 * `prefers-reduced-motion: reduce` 或不支持 `::details-content` 的环境直接走
 * 原生开合；禁用 JS 时现代浏览器仍有纯 CSS 的 `0 ↔ auto` 兜底（containers.css）。
 */

import { useEffect, useRef, type ReactElement } from 'react'
import { locateProseScope } from './content-scope'

const SCOPE_FLAG = 'detailsMotionEnhanced'
const MOTION_ATTR = 'detailsMotion'
const BLOCK_SIZE_VAR = '--details-block-size'
const DEFAULT_DURATION = 240

type Intent = 'open' | 'closed'

interface MotionState {
  intent: Intent
  cancel: () => void
}

function supportsDetailsContent(): boolean {
  try {
    return (
      typeof CSS !== 'undefined' &&
      typeof CSS.supports === 'function' &&
      CSS.supports('selector(::details-content)')
    )
  } catch {
    return false
  }
}

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

/** `::details-content` 当前的块级尺寸（已解析成 px） */
function contentBlockSize(details: HTMLDetailsElement): number {
  try {
    const value = Number.parseFloat(getComputedStyle(details, '::details-content').blockSize)
    return Number.isFinite(value) ? value : 0
  } catch {
    return 0
  }
}

/** 从伪元素的 transition-duration 读动画时长；读不到回落到默认值 */
function transitionDuration(details: HTMLDetailsElement): number {
  try {
    const raw =
      getComputedStyle(details, '::details-content').transitionDuration.split(',')[0]?.trim() ?? ''
    const value = Number.parseFloat(raw)
    if (!Number.isFinite(value)) return DEFAULT_DURATION
    return raw.endsWith('ms') ? value : value * 1000
  } catch {
    return DEFAULT_DURATION
  }
}

function resolveSummary(
  target: EventTarget | null,
): { details: HTMLDetailsElement; summary: HTMLElement } | null {
  if (!(target instanceof Element)) return null
  const summary = target.closest('summary')
  if (!summary) return null
  const details = summary.parentElement
  if (!(details instanceof HTMLDetailsElement)) return null
  return { details, summary }
}

export function DetailsMotionEnhancer(): ReactElement {
  const markerRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    if (!supportsDetailsContent() || prefersReducedMotion()) return

    const scope = locateProseScope(markerRef.current, SCOPE_FLAG)
    if (!scope) return
    scope.dataset[SCOPE_FLAG] = 'true'
    scope.dataset[MOTION_ATTR] = 'js'

    const states = new WeakMap<HTMLDetailsElement, MotionState>()

    const runTransition = (
      details: HTMLDetailsElement,
      intent: Intent,
      duration: number,
      apply: () => void,
    ): void => {
      const state: MotionState = { intent, cancel: () => {} }
      let finished = false

      const cleanup = (): void => {
        finished = true
        window.clearTimeout(timer)
        details.removeEventListener('transitionend', handleTransitionEnd)
      }

      const finalize = (): void => {
        if (finished) return
        cleanup()
        if (states.get(details) === state) states.delete(details)
        // 先同步 open 状态再摘变量：收起时变量还是 0px，摘掉不会瞬间弹回原高度
        details.open = intent === 'open'
        details.style.removeProperty(BLOCK_SIZE_VAR)
      }

      const handleTransitionEnd = (event: TransitionEvent): void => {
        if (event.target !== details) return
        if (event.propertyName && event.propertyName !== 'block-size') return
        finalize()
      }

      // Chrome 对 `::details-content` 的过渡不派发 transitionend，计时器是主路径；
      // 兼容会派发事件的环境，两边都只 finalize 一次。
      const timer = window.setTimeout(finalize, duration + 40)
      details.addEventListener('transitionend', handleTransitionEnd)
      state.cancel = cleanup
      states.set(details, state)

      requestAnimationFrame(() => {
        if (finished) return
        apply()
      })
    }

    const start = (details: HTMLDetailsElement, intent: Intent): void => {
      const duration = transitionDuration(details)

      if (intent === 'open') {
        // 关闭状态下内容不可见，读到的 block-size 是 0；收起动画中途则取当前可见高度
        const current = details.open ? contentBlockSize(details) : 0
        if (!details.open) {
          details.style.setProperty(BLOCK_SIZE_VAR, '0px')
          details.open = true
        }
        // 量自然高度时先关掉过渡：带过渡的 block-size: auto 读到的是过渡起点（0px）
        details.dataset.detailsMeasuring = 'true'
        details.style.setProperty(BLOCK_SIZE_VAR, 'auto')
        const target = contentBlockSize(details)
        details.style.setProperty(BLOCK_SIZE_VAR, `${current}px`)
        // 强制一次样式刷新，再恢复过渡，让过渡从 current 起步
        void details.offsetHeight
        delete details.dataset.detailsMeasuring

        runTransition(details, 'open', duration, () => {
          details.style.setProperty(BLOCK_SIZE_VAR, `${target}px`)
        })
        return
      }

      const current = contentBlockSize(details)
      details.style.setProperty(BLOCK_SIZE_VAR, `${current}px`)
      void details.offsetHeight

      runTransition(details, 'closed', duration, () => {
        details.style.setProperty(BLOCK_SIZE_VAR, '0px')
      })
    }

    const handleClick = (event: MouseEvent): void => {
      if (event.defaultPrevented) return
      // summary 里偶尔会放链接 / 按钮，交给它们自己处理
      if (
        event.target instanceof Element &&
        event.target.closest('a, button, input, select, textarea')
      ) {
        return
      }
      const resolved = resolveSummary(event.target)
      if (!resolved || !scope.contains(resolved.details)) return

      const { details } = resolved
      event.preventDefault()

      const active = states.get(details)
      if (active) active.cancel()

      const nextIntent: Intent = active
        ? active.intent === 'open'
          ? 'closed'
          : 'open'
        : details.open
          ? 'closed'
          : 'open'

      start(details, nextIntent)
    }

    scope.addEventListener('click', handleClick)

    return () => {
      scope.removeEventListener('click', handleClick)
      for (const details of Array.from(scope.querySelectorAll<HTMLDetailsElement>('details'))) {
        states.get(details)?.cancel()
        details.style.removeProperty(BLOCK_SIZE_VAR)
        delete details.dataset.detailsMeasuring
      }
      delete scope.dataset[SCOPE_FLAG]
      delete scope.dataset[MOTION_ATTR]
    }
  }, [])

  return <span ref={markerRef} hidden />
}
