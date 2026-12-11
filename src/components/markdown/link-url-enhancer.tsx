'use client'

/**
 * 正文链接 URL 浮窗（采纳自 Shiro MarkdownLink + FloatPopover，见 docs/MARKDOWN-STYLE.md §13.1）
 *
 * hover / 键盘聚焦正文链接时，在链接下方弹出一张小卡，显示 href 原文——
 * 长链接被截断显示时，读者能核对它到底指向哪里。纯渐进增强：
 * 没有 JS 时链接照常可点，只是没有这张卡。
 *
 * 与 Shiro 的取舍：
 *   - 不引 @floating-ui / motion 依赖。定位用 fixed + 视口钳制，翻转条件
 *     只有一个（下方放不下），比 flip/shift 的通用解轻得多；动画用 CSS
 *     keyframes（微回弹 cubic-bezier），reduced-motion 由 prose.css 全局
 *     transition/animation 归零兜底。
 *   - 浮窗挂 <body>（fixed 定位不随正文容器裁剪），卸载时移除。
 *   - 同一时刻只有一张卡：重新 hover 别的链接时先收旧卡。
 *
 * 边界：
 *   - 标题锚点（.heading-anchor）、脚注引用、图片内部链接不弹——前两者
 *     的 href 没有信息量，图片卡由 MediaEnhancer 的预览负责。
 *   - 站内相对链接（#锚点等）不弹；只有 http(s) 完整 URL 才有核对价值。
 *   - 触屏没有 hover，pointerType 为 touch 时不弹（与「移动端不弹」定案一致）。
 */

import { useEffect, useRef, type ReactElement } from 'react'
import { locateProseScope } from './content-scope'

const SCOPE_FLAG = 'linkUrlEnhanced'
const LINK_SELECTOR = '.prose a[href]'

/** 浮窗与链接的间距（px），与 link-pop.css 的动画位移量同源 */
const GAP = 6

interface Card {
  el: HTMLSpanElement
  anchor: HTMLElement
}

function isPopupCandidate(link: Element): boolean {
  if (link.closest('.heading-anchor')) return false
  if (link.closest('.footnote-ref, .footnotes, .md-mention')) return false
  // 图片链接不弹 URL 浮窗：`closest` 从 target 往上找，`a > img` 只匹配 img 自己，
  // 当 target 是 `<a>`（图片边缘 / padding 区域）时排除失效——相册的
  // `<a class="md-gallery__link"><img></a>` 就会漏进来。改成判断「链接内是否包着图」：
  // `<a>` 包含 `<img>` / `<picture>` 时，图片预览（MediaEnhancer）负责展示，
  // URL 浮窗是重复信息。
  if (link.closest('picture') || link.closest('img')) return false
  if (link instanceof HTMLAnchorElement && link.querySelector('img, picture')) return false
  // 链接卡片自己就是 URL 的视觉表达，再弹一个 URL 浮窗是同一句话说两遍
  if (link.closest('.md-link-card')) return false
  const href = link.getAttribute('href') ?? ''
  return /^https?:\/\//i.test(href)
}

function resolveLink(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null
  const link = target.closest<HTMLElement>(LINK_SELECTOR)
  if (!link || !isPopupCandidate(link)) return null
  return link
}

/** 定位：默认链接正下方，下方放不下（含视口高度不足）翻到上方；水平钳进视口。 */
function place(card: HTMLElement, anchor: HTMLElement): void {
  const rect = anchor.getBoundingClientRect()
  // 先让卡片可见再量（display:none 量不出尺寸）
  card.style.left = '0px'
  card.style.top = '0px'
  const size = card.getBoundingClientRect()
  const vw = document.documentElement.clientWidth
  const vh = document.documentElement.clientHeight

  const below = rect.bottom + GAP
  const above = rect.top - GAP - size.height
  const top = below + size.height <= vh ? below : Math.max(4, above)

  // 水平：默认与链接左缘对齐，右边放不下就右移，再放不下就贴视口右缘
  let left = rect.left
  if (left + size.width > vw - 8) left = Math.max(8, vw - 8 - size.width)

  card.style.left = `${Math.round(left)}px`
  card.style.top = `${Math.round(top)}px`
}

export function LinkUrlEnhancer(): ReactElement {
  const markerRef = useRef<HTMLSpanElement>(null)
  const cardRef = useRef<Card | null>(null)
  const hideTimerRef = useRef<number>(0)

  useEffect(() => {
    const scope = locateProseScope(markerRef.current, SCOPE_FLAG)
    if (!scope) return
    scope.dataset[SCOPE_FLAG] = 'true'

    const hide = (): void => {
      const card = cardRef.current
      if (!card) return
      cardRef.current = null
      // 退场 0.2s 淡出（Shiro 同款）：先播退场再摘节点
      const el = card.el
      el.classList.add('md-link-pop--out')
      window.setTimeout(() => el.remove(), 200)
    }

    const scheduleHide = (): void => {
      window.clearTimeout(hideTimerRef.current)
      hideTimerRef.current = window.setTimeout(hide, 120)
    }

    const cancelHide = (): void => {
      window.clearTimeout(hideTimerRef.current)
    }

    const show = (anchor: HTMLElement): void => {
      cancelHide()
      hide()
      const href = anchor.getAttribute('href') ?? ''
      const el = document.createElement('span')
      el.className = 'md-link-pop'
      el.setAttribute('role', 'tooltip')
      const text = document.createElement('span')
      text.className = 'md-link-pop__url'
      text.textContent = href
      el.appendChild(text)
      document.body.appendChild(el)
      place(el, anchor)
      cardRef.current = { el, anchor }
    }

    const handleOver = (event: MouseEvent): void => {
      // 触屏不弹：浏览器对 tap 也派发 mouseover，pointerType 能透出的话直接放过
      if ((event as MouseEvent & { pointerType?: string }).pointerType === 'touch') return
      const link = resolveLink(event.target)
      if (link && link !== cardRef.current?.anchor) show(link)
    }

    const handleOut = (event: MouseEvent): void => {
      const link = resolveLink(event.target)
      if (!link) return
      // 指针移到卡片上也算离开链接，但卡片短暂停留后自行退场
      scheduleHide()
    }

    const handleFocusIn = (event: FocusEvent): void => {
      const link = resolveLink(event.target)
      if (link && event.target === link) show(link)
    }

    const handleFocusOut = (): void => {
      hide()
    }

    const handleScrollOrResize = (): void => {
      // 滚动时链接位置变了，卡片跟着走（不重算翻转，够用且轻）
      const card = cardRef.current
      if (!card) return
      const rect = card.anchor.getBoundingClientRect()
      card.el.style.left = `${Math.round(rect.left)}px`
      card.el.style.top = `${Math.round(rect.bottom + GAP)}px`
    }

    scope.addEventListener('mouseover', handleOver)
    scope.addEventListener('mouseout', handleOut)
    scope.addEventListener('focusin', handleFocusIn)
    scope.addEventListener('focusout', handleFocusOut)
    window.addEventListener('scroll', handleScrollOrResize, true)
    window.addEventListener('resize', handleScrollOrResize)

    return () => {
      window.clearTimeout(hideTimerRef.current)
      scope.removeEventListener('mouseover', handleOver)
      scope.removeEventListener('mouseout', handleOut)
      scope.removeEventListener('focusin', handleFocusIn)
      scope.removeEventListener('focusout', handleFocusOut)
      window.removeEventListener('scroll', handleScrollOrResize, true)
      window.removeEventListener('resize', handleScrollOrResize)
      hide()
      delete scope.dataset[SCOPE_FLAG]
    }
  }, [])

  return <span ref={markerRef} hidden />
}
