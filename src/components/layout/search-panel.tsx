'use client'

import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { SearchHit } from '@/lib/api/domain/taxonomy'
import { iconClass } from '@/components/ui/icons'
import { articlePath, notePath } from '@/lib/routes'
import { statusStore } from '@/lib/status/store'
import { cn } from '@/lib/utils/cn'

interface SearchPanelProps {
  open: boolean
  onClose: () => void
  labels: {
    title: string
    placeholder: string
    empty: string
    emptyHint: string
    loading: string
    failed: string
    hint: string
    /** 命中总数：`“{keyword}” 命中 {total} 条` */
    hitSummary: string
    loadMore: string
    /** 结果条目的类型标签：文章 / 日记 */
    kindPost: string
    kindNote: string
  }
}

interface SearchResponse {
  hits: SearchHit[]
  total: number
  hasNext: boolean
  failed: boolean
}

/**
 * 搜索面板 —— 全站唯一的搜索入口。
 *
 * 搜索能力已经**全部收敛到这里**：独立的 `/search` 页面已删除，面板不再是
 * 「预览前 5 条 + 回车跳走」的预览层，而是承载完整结果集（含「加载更多」）。
 * 结果来自后端 `/search` 接口与同一个 adapter；这里不重新实现检索逻辑，
 * 也不在前端做模糊匹配。
 *
 * 交互约定：
 *   - 输入即搜（去抖 220ms）；结果按页追加，「加载更多」取下一页。
 *   - 用 ⌘K / Ctrl+K 打开，Esc 关闭；两者都不拦截输入框内的普通按键。
 *   - 焦点管理：打开时焦点进输入框，关闭时还原到打开前的元素。
 *   - 请求去抖 + 请求序号丢弃过期响应，避免快速输入时旧结果覆盖新结果。
 *
 * 关键词变化时**重置分页**：继续追加上一页的结果会把两个关键词的结果混在一起。
 * 关闭时不清空关键词：再次打开通常是想接着找上次的东西。
 */
export function SearchPanel({ open, onClose, labels }: SearchPanelProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const restoreFocusRef = useRef<HTMLElement | null>(null)
  const requestId = useRef(0)

  const [keyword, setKeyword] = useState('')
  const [state, setState] = useState<SearchResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  // 打开时记录来源元素，关闭后还原焦点（键盘用户不会「丢位置」）
  useEffect(() => {
    if (!open) return
    restoreFocusRef.current = document.activeElement as HTMLElement | null
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30)
    return () => {
      window.clearTimeout(timer)
      restoreFocusRef.current?.focus?.()
    }
  }, [open])

  // Esc 关闭 + 焦点陷阱（面板内 Tab 循环）
  useEffect(() => {
    if (!open) return

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab' || !panelRef.current) return

      const focusables = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])',
      )
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  /** 取第 page 页；`append` 为 false 时替换整份结果（关键词变了） */
  const runSearch = useCallback(async (value: string, page: number, append: boolean) => {
    const trimmed = value.trim()
    if (trimmed.length === 0) {
      setState(null)
      setLoading(false)
      return
    }

    const current = ++requestId.current
    if (append) setLoadingMore(true)
    else setLoading(true)

    try {
      const response = await fetch(
        `/api/search?q=${encodeURIComponent(trimmed)}&page=${page}`,
        { headers: { accept: 'application/json' } },
      )
      if (current !== requestId.current) return
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const data = (await response.json()) as {
        hits: SearchHit[]
        total: number
        hasNext?: boolean
        failed?: boolean
      }
      // BFF 用 200 + failed 表达「后端取数失败」，面板只需知道失败与否
      if (data.failed) {
        statusStore.reportApiFailure()
        setState({ hits: [], total: 0, hasNext: false, failed: true })
        return
      }
      statusStore.reportApiSuccess()
      const hits = data.hits ?? []
      setState((previous) => ({
        hits: append ? [...(previous?.hits ?? []), ...hits] : hits,
        total: data.total ?? 0,
        hasNext: Boolean(data.hasNext),
        failed: false,
      }))
    } catch {
      if (current !== requestId.current) return
      statusStore.reportApiFailure()
      setState({ hits: [], total: 0, hasNext: false, failed: true })
    } finally {
      if (current === requestId.current) {
        setLoading(false)
        setLoadingMore(false)
      }
    }
  }, [])

  // 关键词变化：回到第 1 页重取（不追加，否则两个关键词的结果会混在一起）
  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => void runSearch(keyword, 1, false), 220)
    return () => window.clearTimeout(timer)
  }, [keyword, open, runSearch])

  if (!open) return null

  const trimmed = keyword.trim()
  const loadMore = () => {
    if (!state?.hasNext || loadingMore) return
    void runSearch(keyword, Math.floor(state.hits.length / 10) + 1, true)
  }

  return (
    <div className="search-panel fixed inset-0 z-[var(--z-overlay)]">
      {/* 遮罩：点击关闭；不使用黑色蒙版，用纸面 + 轻模糊，保持「纸上浮起」的层次 */}
      <button
        type="button"
        aria-label={labels.title}
        onClick={onClose}
        className="absolute inset-0 animate-[fade-in_var(--duration-fast)_var(--ease-out-soft)] cursor-default bg-[var(--surface)]/60 backdrop-blur-[2px]"
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={labels.title}
        className={cn(
          'relative mx-auto mt-[12vh] w-[calc(100%-1.5rem)] max-w-[36rem]',
          'glass-panel overflow-hidden rounded-[var(--radius-md)]',
          'animate-[panel-in_var(--duration-base)_var(--ease-out-soft)]',
        )}
      >
        <div className="rounded-rule-bottom flex items-center gap-3 border-b border-[var(--edge)] px-4 py-3">
          <i className={cn('size-[1.05rem]', 'shrink-0', 'text-[var(--text-tertiary)]', 'i-mingcute-search-line')} />
          <label htmlFor={inputId} className="sr-only">
            {labels.title}
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="search"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={labels.placeholder}
            autoComplete="off"
            spellCheck={false}
            className="text-lead placeholder:text-small min-w-0 flex-1 bg-transparent py-1 font-sans text-[var(--text-heading)] outline-none placeholder:font-sans placeholder:text-[var(--text-secondary)]"
          />
          <kbd className="meta hidden shrink-0 rounded-[var(--radius-xs)] border border-[var(--edge)] px-2 py-1 text-[var(--text-secondary)] sm:block">
            Esc
          </kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto overscroll-contain">
          {loading ? (
            <p className="meta px-4 py-6">{labels.loading}</p>
          ) : state?.failed ? (
            <p className="text-small px-4 py-6 text-[var(--text-secondary)]">{labels.failed}</p>
          ) : state && state.hits.length > 0 ? (
            <>
              <p className="meta px-4 pt-4">
                {labels.hitSummary
                  .replaceAll('{keyword}', trimmed)
                  .replaceAll('{total}', String(state.total))}
              </p>
              <ul className="rounded-rule-list divide-y divide-[var(--edge)]">
                {state.hits.map((hit) => (
                  <li key={`${hit.kind}-${hit.id}`}>
                    <a
                      href={
                        hit.kind === 'post' && hit.categorySlug
                          ? (articlePath(hit.categorySlug, hit.slug ?? '') ?? undefined)
                          : notePath(hit.nid ?? hit.id)
                      }
                      onClick={onClose}
                      className="group flex flex-col gap-1 px-4 py-3 transition-colors duration-[var(--duration-fast)] hover:bg-[var(--accent-wash)]"
                    >
                      <span className="text-meta flex items-center gap-2 text-[var(--text-secondary)]">
                        <span>{hit.kind === 'post' ? labels.kindPost : labels.kindNote}</span>
                        {hit.categoryName ? <span>· {hit.categoryName}</span> : null}
                      </span>
                      <span className="text-body font-sans leading-[1.5] text-[var(--text-heading)]">
                        {hit.title}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
              {state.hasNext ? (
                <div className="rounded-rule-top border-t border-[var(--edge)] px-4 py-3">
                  <button
                    type="button"
                    onClick={loadMore}
                    disabled={loadingMore}
                    className="meta inline-flex items-center gap-1 text-[var(--accent-strong)] transition-opacity duration-[var(--duration-fast)] disabled:opacity-40"
                  >
                    <i
                      aria-hidden="true"
                      className={iconClass('loadMore', 'size-[0.9em]')}
                    />
                    {loadingMore ? labels.loading : labels.loadMore}
                  </button>
                </div>
              ) : null}
            </>
          ) : trimmed ? (
            <div className="px-4 py-6">
              <p className="text-small text-[var(--text-heading)]">{labels.empty}</p>
              <p className="text-caption mt-1 text-[var(--text-secondary)]">{labels.emptyHint}</p>
            </div>
          ) : (
            <p className="meta px-4 py-6">{labels.hint}</p>
          )}
        </div>
      </div>
    </div>
  )
}
