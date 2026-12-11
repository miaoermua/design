'use client'

/**
 * 代码块增强器
 *
 * 服务端已经把卡片骨架（标题栏 / 行号槽 / 滚动区）和 Shiki 高亮一起产出，
 * 这里只补三件必须跑在浏览器里的事：
 *
 *   1. 复制按钮 —— 放进标题栏右侧，始终可见（不依赖 hover，手机也能点到）
 *   2. 复制行为 —— 从 `.line` 逐个取文本再拼行，因此**不含行号、语言标识与装饰**
 *   3. 折叠 —— 内容高于视口一半时才出现「展开」，短代码块不留多余控件
 *
 * 不重新解析 Shiki 的 HTML：DOM 只被读取文本与测量高度，`<pre>` 一棵子树原样保留。
 * 写法沿用 `media-enhancer` / `spoiler-enhancer` 的既有约定：定位当前正文容器、
 * 挂 `data-*` 状态、卸载时全部还原。
 */

import { useEffect, useRef, type ReactElement } from 'react'
import { ICON } from '@/components/ui/icons'
import { useLocale } from '@/lib/i18n/client'
import { t } from '@/lib/i18n/dictionary'
import { locateProseScope } from './content-scope'

const BLOCK_SELECTOR = '.code-block'
/** mermaid 块自带 `<pre>`，但不属于普通代码块，必须跳过 */
const MERMAID_SELECTOR = '.mermaid-block'
const SCOPE_FLAG = 'codeEnhanced'

/** 图标名收敛到 `ui/icons.ts` 的语义表；这里是 innerHTML 场景，只能拼字符串 */
const COPY_ICON = `<i class="${ICON.copy}"></i>`
const CHECK_ICON = `<i class="${ICON.copied}"></i>`
const WARN_ICON = `<i class="${ICON.error}"></i>`

/** 折叠阈值：视口一半，与 Shiro 的 `max-h-[50vh]` 同口径 */
const COLLAPSE_RATIO = 0.5

/** 从代码块里取出可复制的纯文本 */
function readCode(block: HTMLElement): string {
  const lines = block.querySelectorAll<HTMLElement>('.code-block__content .line')

  // Shiki 输出：一行一个 `.line`，直接拼文本即不含任何装饰
  if (lines.length > 0) {
    return Array.from(lines, (line) => line.textContent ?? '').join('\n')
  }

  // 纯文本降级（未知语言 / 高亮失败）：整个 `<code>` 原样取
  const code = block.querySelector('.code-block__content code')
  return code?.textContent ?? ''
}

/** 兜底复制：剪贴板 API 不可用时（非安全上下文 / 权限被拒）走选区 + 命令 */
function legacyCopy(text: string): boolean {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0'
  document.body.appendChild(area)

  try {
    area.select()
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    area.remove()
  }
}

/** 复制按钮：图标两层叠放，状态只切 `data-state`，不在 JS 里改内容 */
function createCopyButton(label: string): HTMLButtonElement {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'code-block__copy'
  button.setAttribute('aria-label', label)
  button.innerHTML = [
    `<span class="code-block__copy-icon">${COPY_ICON}</span>`,
    `<span class="code-block__copy-done">${CHECK_ICON}</span>`,
    `<span class="code-block__copy-fail">${WARN_ICON}</span>`,
  ].join('')
  return button
}

export function CodeBlockEnhancer(): ReactElement {
  const locale = useLocale()
  const markerRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const scope = locateProseScope(markerRef.current, SCOPE_FLAG)
    if (!scope) return
    scope.dataset[SCOPE_FLAG] = 'true'

    const timers = new Set<number>()
    const blocks = Array.from(scope.querySelectorAll<HTMLElement>(BLOCK_SELECTOR)).filter(
      (block) => !block.closest(MERMAID_SELECTOR),
    )

    const copyLabel = t(locale, 'code.copy')

    /** 复制成功后短暂展示状态 */
    const flash = (button: HTMLButtonElement, state: 'copied' | 'failed'): void => {
      button.dataset.state = state
      const timer = window.setTimeout(() => {
        delete button.dataset.state
        button.setAttribute('aria-label', copyLabel)
        timers.delete(timer)
      }, 1800)
      timers.add(timer)
    }

    const handleCopy = (event: MouseEvent): void => {
      const button = (event.target as Element | null)?.closest<HTMLButtonElement>(
        '.code-block__copy',
      )
      if (!button) return

      const block = button.closest<HTMLElement>(BLOCK_SELECTOR)
      if (!block) return

      event.preventDefault()
      const text = readCode(block)

      const done = (): void => {
        button.setAttribute('aria-label', t(locale, 'code.copied'))
        flash(button, 'copied')
      }
      const fail = (): void => {
        if (legacyCopy(text)) done()
        else {
          button.setAttribute('aria-label', t(locale, 'code.copyFailed'))
          flash(button, 'failed')
        }
      }

      // 剪贴板写入是异步的，且在没有权限的环境里会 reject
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(done, fail)
      } else {
        fail()
      }
    }

    const handleExpand = (event: MouseEvent): void => {
      const button = (event.target as Element | null)?.closest<HTMLButtonElement>(
        '.code-block__expand',
      )
      if (!button) return

      const block = button.closest<HTMLElement>(BLOCK_SELECTOR)
      if (!block) return

      event.preventDefault()
      // 用户主动展开后不再自动收回：窗口变窄时重新折叠会打断阅读
      block.dataset.collapsed = 'false'
      block.dataset.expanded = 'user'
      button.hidden = true
    }

    /**
     * 折叠判定：只在内容高于视口一半时生效。
     *
     * 用 `scrollHeight` 读真实高度，因此不受上一次 `max-height` 影响 ——
     * 展开状态也能正确算回「要不要折叠」。
     */
    const measure = (block: HTMLElement): void => {
      if (block.classList.contains('code-block--expand')) return
      if (block.dataset.expanded === 'user') return

      const body = block.querySelector<HTMLElement>('.code-block__body')
      const expand = block.querySelector<HTMLButtonElement>('.code-block__expand')
      if (!body || !expand) return

      // 隐藏元素（折叠的 details、切走的 tab）测不出高度，先不判定
      if (body.clientHeight === 0) return

      const limit = window.innerHeight * COLLAPSE_RATIO
      const overflow = body.scrollHeight > limit
      block.dataset.collapsed = overflow ? 'true' : 'false'
      expand.hidden = !overflow
    }

    /**
     * 折叠时若有整行高亮（`.line.highlighted` / diff 行），自动把第一处
     * 滚到折叠窗口里（采纳自 Shiro，0.7 定案 docs/MARKDOWN-STYLE.md §13.1）：
     * 作者标出重点行，折叠却把它裁在视窗外，标记就失去了意义。
     * 只在折叠态生效（展开态整块可见，无需滚动）；纯 JS 交互，不改 CSS。
     */
    const scrollToHighlighted = (block: HTMLElement): void => {
      if (block.dataset.collapsed !== 'true') return
      const target = block.querySelector<HTMLElement>(
        '.code-block__content .line.highlighted, .code-block__content .line.diff',
      )
      const body = block.querySelector<HTMLElement>('.code-block__body')
      if (!target || !body) return
      // scrollIntoView 会带动整页滚动；这里只滚卡片内部的截断容器
      const targetTop = target.offsetTop - body.offsetTop
      body.scrollTop = Math.max(targetTop - body.clientHeight / 2 + target.clientHeight / 2, 0)
    }

    const mounted: HTMLElement[] = []

    for (const block of blocks) {
      if (block.dataset.codeReady === 'true') continue
      block.dataset.codeReady = 'true'
      mounted.push(block)

      const header = block.querySelector<HTMLElement>('.code-block__header')
      if (header) header.appendChild(createCopyButton(copyLabel))

      // 行号只是给眼睛的刻度（默认不渲染，作者写 showLineNumbers 才有）：
      // 读屏念出「1 2 3 …」是纯噪声。属性在这里补而不是服务端写死 ——
      // 安全边界不放行 `aria-*`，作者手写的 aria-hidden 会被清洗掉
      // （见 `lib/content/sanitize.ts`）。
      block.querySelector('.code-block__gutter')?.setAttribute('aria-hidden', 'true')

      // 「展开」按钮放在卡片尾部，样式用渐变把代码压暗过渡到它
      const expand = document.createElement('button')
      expand.type = 'button'
      expand.className = 'code-block__expand'
      expand.hidden = true
      expand.innerHTML = `<span>${t(locale, 'code.expand')}</span>`
      block.appendChild(expand)

      measure(block)
      scrollToHighlighted(block)
    }

    // 视口变化会改变「一半」的高度，重新判定一次；已手动展开的块跳过
    let frame = 0
    const handleResize = (): void => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        frame = 0
        for (const block of mounted) measure(block)
      })
    }

    scope.addEventListener('click', handleCopy)
    scope.addEventListener('click', handleExpand)
    window.addEventListener('resize', handleResize)

    return () => {
      scope.removeEventListener('click', handleCopy)
      scope.removeEventListener('click', handleExpand)
      window.removeEventListener('resize', handleResize)
      if (frame) window.cancelAnimationFrame(frame)
      for (const timer of timers) window.clearTimeout(timer)
      timers.clear()

      // 还原成服务端产出的样子：摘掉增强节点与状态属性
      for (const block of mounted) {
        block.querySelector('.code-block__copy')?.remove()
        block.querySelector('.code-block__expand')?.remove()
        delete block.dataset.codeReady
        delete block.dataset.collapsed
        delete block.dataset.expanded
      }
      delete scope.dataset[SCOPE_FLAG]
    }
  }, [locale])

  return <span ref={markerRef} hidden />
}
