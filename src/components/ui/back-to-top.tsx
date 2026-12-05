'use client'

import { MingCuteIcon } from '@/components/ui/mingcute-icon'
import { useReadingProgress } from '@/components/ui/reading-progress'
import { useLocale } from '@/lib/i18n/client'
import { t } from '@/lib/i18n/dictionary'
import { cn } from '@/lib/utils/cn'

interface BackToTopProps {
  label?: string
  className?: string
  /**
   * 正文元素 id：传入时按钮升级为「进度环 + 百分比」+「回到顶部」两行结构：
   * 上一行进度环继承阅读进度（与目录行的环形进度同一口径），读完环闭合；
   * 下一行是箭头 + 文字的回顶入口。两行同属一个按钮，点任意处都回顶。
   * 缺省时退化为纯「图标 + 文字」单行。
   */
  targetId?: string
}

const RING_SIZE = 22
const RING_STROKE = 2
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

/**
 * 回到顶部：进度环 + 回顶入口，内联在阅读辅助区目录下方。
 *
 * 不做固定在右下角的浮标：那个位置会盖住正文与移动端操作栏，
 * 而「回到顶部」是阅读辅助，不该比正文更抢眼。
 * 平滑滚动只在用户没有要求减少动效时启用。
 */
export function BackToTop({ label, className, targetId }: BackToTopProps) {
  const locale = useLocale()
  const percent = useReadingProgress(targetId ?? '')
  const showRing = typeof targetId === 'string' && targetId.length > 0
  const offset = RING_CIRCUMFERENCE * (1 - percent / 100)

  const handleClick = () => {
    const reduce =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        'group text-meta inline-flex flex-col items-start gap-2 rounded-[var(--radius-sm)] text-left text-[var(--text-secondary)] transition-colors duration-[var(--duration-fast)] hover:text-[var(--text-heading)] focus-visible:outline focus-visible:outline-offset-[var(--focus-ring-offset)] focus-visible:outline-[var(--focus-ring-color)]',
        className,
      )}
      aria-label={label ?? t(locale, 'action.backToTop')}
      data-reading-progress={showRing ? percent : undefined}
    >
      {showRing ? (
        <span aria-hidden="true" className="inline-flex items-center gap-2">
          {/* 进度环：底环 edge，进度 accent，两端圆角（stroke-linecap: round）——
              与目录行的环形进度同一画法；环本身就是进度。 */}
          <svg
            viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
            width={RING_SIZE}
            height={RING_SIZE}
            className="shrink-0 -rotate-90"
          >
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke="var(--edge)"
              strokeWidth={RING_STROKE}
            />
            <circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={RING_STROKE}
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={offset}
              className="motion-safe:transition-[stroke-dashoffset] motion-safe:duration-150"
            />
          </svg>
          <span className="text-meta leading-none font-medium tracking-[-0.02em] tabular-nums">
            {percent}%
          </span>
        </span>
      ) : null}
      {/* 回顶入口始终可见——进度 100% 后它正是最有用的时刻，不能藏起来 */}
      <span aria-hidden="true" className="inline-flex items-center gap-2">
        <MingCuteIcon name="mingcute:arrow-up-line" className="size-[0.875rem]" />
        <span>{label ?? t(locale, 'action.backToTop')}</span>
      </span>
    </button>
  )
}
