'use client'

/**
 * 折叠块打印增强器
 *
 * `::: details` 产出的是原生 `<details>`，收起的部分在打印/存 PDF 时**不会**出现在纸面上
 * —— 读者看到的是一个只有概要、没有内容的段落。对编辑式长文来说这是信息静默丢失。
 *
 * 为什么不用纯 CSS：收起状态的 `<details>` 由浏览器自己隐藏非 `summary` 子节点
 * （新版 Chrome 走 `::details-content` 的 `content-visibility`），把子元素改成
 * `display: block` 并不生效，还容易在别的引擎上表现不一致。所以这里在
 * `beforeprint` 里把收起的块打开，`afterprint` 再还原作者原本的折叠状态 ——
 * 只改动打印瞬间，页面上用户手动展开/收起的结果不会被覆盖。
 *
 * 没有 `beforeprint` 的环境（少数浏览器）退回 `matchMedia('print')` 监听，
 * 两者都不支持时无副作用：折叠块在纸上少一段，页面行为不变。
 */

import { useEffect, useRef, type ReactElement } from 'react'
import { locateProseScope } from './content-scope'

const DETAILS_SELECTOR = '.md-details'
const SCOPE_FLAG = 'detailsPrintEnhanced'

export function DetailsPrintEnhancer(): ReactElement {
  const markerRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const scope = locateProseScope(markerRef.current, SCOPE_FLAG)
    if (!scope) return
    scope.dataset[SCOPE_FLAG] = 'true'

    /** 本次打印临时展开的块，打印结束后按原样收起 */
    let opened: HTMLDetailsElement[] = []

    const expand = (): void => {
      // 上一次打印若中途失败没还原，先清空，避免状态越滚越大
      opened = []
      for (const node of Array.from(scope.querySelectorAll<HTMLDetailsElement>(DETAILS_SELECTOR))) {
        if (node.open) continue
        node.open = true
        opened.push(node)
      }
    }

    const restore = (): void => {
      for (const node of opened) node.open = false
      opened = []
    }

    window.addEventListener('beforeprint', expand)
    window.addEventListener('afterprint', restore)

    // 兜底：不支持 beforeprint 的环境用打印媒体查询的 change 事件
    const media = window.matchMedia?.('print')
    const handleMedia = (event: MediaQueryListEvent): void => {
      if (event.matches) expand()
      else restore()
    }
    media?.addEventListener?.('change', handleMedia)

    return () => {
      window.removeEventListener('beforeprint', expand)
      window.removeEventListener('afterprint', restore)
      media?.removeEventListener?.('change', handleMedia)
      // 卸载时把临时展开的块还回去，避免热更新后残留
      restore()
      delete scope.dataset[SCOPE_FLAG]
    }
  }, [])

  return <span ref={markerRef} hidden />
}
