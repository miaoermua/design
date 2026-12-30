'use client'

import type { MouseEvent, RefObject } from 'react'
import { DialogHeader } from '@/components/ui/dialog'
import { ResponsiveDialog } from '@/components/ui/responsive-dialog'
import { iconClass } from '@/components/ui/icons'
import { Prose } from '@/components/ui/prose'
import { languageLabel } from '@/lib/i18n/config'
import { useLocale } from '@/lib/i18n/client'
import { t, tf, type MessageKey } from '@/lib/i18n/dictionary'
import type { InsightsDifficulty } from '@/lib/content/insights'
import type { AiInsightsView } from '../read'

/** 只存字典键：难度文案在渲染时按当前 locale 取 */
const DIFFICULTY_KEY: Record<InsightsDifficulty, MessageKey> = {
  easy: 'insights.easy',
  medium: 'insights.medium',
  hard: 'insights.hard',
}

/**
 * 手机托盘的两档高度：打开只到 60%（摘要卡和原文还露在上面，像「掀开一角」），
 * 上滑拉到 90% 再读。配合 `sheetExpandBeforeScroll`：低档时上滑是拉高托盘、
 * 不是滚内容；拉满后内容才滚，滚回顶部再下拉则降档 / 收起（Material 3 底部抽屉）。
 * 模块级常量：VaulSheet 的 effect 依赖它，每次渲染新建数组会反复重置档位。
 */
const SHEET_SNAP_POINTS = [0.6, 0.9] as const

export interface InsightsDialogProps {
  insights: AiInsightsView
  /** 窗内标题的 id，供 `aria-labelledby` 使用 */
  titleId: string
  /** 关窗后焦点回到触发按钮 */
  returnFocusRef?: RefObject<HTMLElement | null>
  onClose: () => void
  /** 点击精读里的 `§` 引用时调用；目标找不到时调用方会选择不动 */
  onJumpToRef: (targetId: string) => void
}

/**
 * AI 精读窗口
 *
 * 结构：固定标题栏 + 独立滚动的正文 + 固定署名栏。
 * 正文全部是**服务端已渲染并净化**的 HTML（`renderMarkdown` 走 sanitize-html），
 * 这里只负责把它放进 `Prose`——包括 Mermaid、KaTeX 的补水流程。
 * 不在这里重新解析 Markdown，也不把 AI 原文交给文章正文的解析器。
 *
 * `genre` 是 Core 的开放 key（`architecture` / `diary` …），只做分类不做文案，
 * 因此不直接抛给读者；展示的是阅读时长、难度、语种这三件读者真会用到的事。
 */
export function InsightsDialog({
  insights,
  titleId,
  returnFocusRef,
  onClose,
  onJumpToRef,
}: InsightsDialogProps) {
  const locale = useLocale()
  const { meta, refs, isFallback, isTranslation, lang } = insights

  const facts = [
    meta.readingMinutes ? tf(locale, 'insights.minutes', { count: meta.readingMinutes }) : null,
    meta.difficulty ? t(locale, DIFFICULTY_KEY[meta.difficulty]) : null,
    isTranslation
      ? t(locale, 'insights.translation')
      : isFallback
        ? tf(locale, 'summary.original', { lang: languageLabel(lang) })
        : null,
  ].filter((item): item is string => Boolean(item))

  const unresolved = refs.total - refs.resolved

  /**
   * 引用是页内锚点：默认行为会在滚动锁定的背景上跳一次、什么也看不到。
   * 因此截下来交给调用方——先关窗、再滚到正文对应章节。
   * 非页内链接（含任何外部地址）不拦截。
   */
  function handleBodyClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target
    if (!(target instanceof Element)) return

    const anchor = target.closest('a')
    if (!(anchor instanceof HTMLAnchorElement)) return

    const href = anchor.getAttribute('href') ?? ''
    if (!href.startsWith('#') || href.length < 2) return

    event.preventDefault()
    let id = href.slice(1)
    try {
      id = decodeURIComponent(id)
    } catch {
      // 非法转义：保持原样，交给 getElementById 判定
    }
    onJumpToRef(id)
  }

  const header = (showClose: boolean) => (
    <DialogHeader
      titleId={titleId}
      title={
        <span className="inline-flex items-center gap-2">
          <i
            aria-hidden="true"
            className={iconClass('ai', 'size-[1.1em] text-[var(--text-tertiary)]')}
          />
          {t(locale, 'insights.title')}
        </span>
      }
      intro={facts.length > 0 ? facts.join(' · ') : null}
      closeLabel={t(locale, 'insights.close')}
      onClose={onClose}
      showClose={showClose}
    />
  )

  /*
   * 宽屏是居中弹窗；手机是全局底部托盘（与订阅、友链申请同一套外壳）。
   * 托盘里不放关闭按钮：标题栏在滚动区之外、始终在顶部，把手点按即收起，
   * 下拉标题栏或在正文顶部下拉都能收起——不需要「滚回顶部才够得着」的关闭键。
   * 正文标 `data-sheet-scroll`：手势层按它判断「到顶才归拖拽」；表格、代码块
   * 的横滑由手势层的方向锁放行。
   */
  return (
    <ResponsiveDialog
      open
      labelledBy={titleId}
      onClose={onClose}
      size="lg"
      className="ai-insights"
      sheetClassName="ai-insights"
      sheetHandleLabel={t(locale, 'insights.close')}
      sheetTopContent={header(false)}
      sheetSnapPoints={SHEET_SNAP_POINTS}
      sheetExpandBeforeScroll
      returnFocusRef={returnFocusRef}
    >
      {({ showClose }) => (
        <>
          {showClose ? header(true) : null}

          <div
            className="folio-dialog__body ai-insights__body"
            data-sheet-scroll=""
            onClick={handleBodyClick}
          >
            <Prose html={insights.leadHtml} className="prose--compact" />
            {insights.restHtml ? (
              <div className="ai-insights__rest">
                <Prose html={insights.restHtml} className="prose--compact" />
              </div>
            ) : null}
          </div>

          {/* 署名栏只报引用命中情况；不再写「由 Mix Space Core 生成」——
              标题旁的 AI 图标与「AI 精读」已经说明来源。没有引用就整栏不渲染。 */}
          {refs.total > 0 ? (
            <p className="folio-dialog__foot">
              {tf(locale, 'insights.references', { count: refs.total })}
              {unresolved > 0 ? tf(locale, 'insights.unresolved', { count: unresolved }) : null}
            </p>
          ) : null}
        </>
      )}
    </ResponsiveDialog>
  )
}