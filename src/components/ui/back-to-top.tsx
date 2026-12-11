'use client'

import { useLocale } from '@/lib/i18n/client'
import { t } from '@/lib/i18n/dictionary'
import { cn } from '@/lib/utils/cn'
import { useReadingProgress } from './reading-progress'

interface BackToTopProps {
  label?: string
  className?: string
  /**
   * 正文元素 id：传入时按钮按阅读进度显隐——页面在顶部（进度 ≤ 10%）时
   * 隐藏（`opacity-0` + `pointer-events-none`），滚开后才淡入。
   * 与 Shiro ReadIndicator 同一规则：顶部没有可回的「顶」，按钮不该常驻。
   * 缺省时常驻显示（非阅读页的通用场景）。
   */
  targetId?: string
}

/** 显隐阈值：进度超过 10% 才出现（Shiro 同款），留出「刚离开顶部」的呼吸 */
const SHOW_THRESHOLD = 10

/**
 * 回到顶部：纯回顶入口，内联在阅读辅助区目录下方。
 *
 * 与阅读进度**解耦**：进度环由 `ReadingProgressRing` 独立承载，这里只借
 * 同一口径的进度数据做显隐判断——进度是展示，回顶是动作，两个元素。
 *
 * 显隐动画走全局动效变量（`--duration-base` / `--ease-out-soft`），
 * 与悬浮操作组的淡入淡出同一节奏；`prefers-reduced-motion` 下由
 * `motion-safe:` 前缀自动退化为无动画显隐。
 * 不做固定在右下角的浮标：那个位置会盖住正文与移动端操作栏，
 * 而「回到顶部」是阅读辅助，不该比正文更抢眼。
 * 平滑滚动只在用户没有要求减少动效时启用。
 */
export function BackToTop({ label, className, targetId }: BackToTopProps) {
  const locale = useLocale()
  const percent = useReadingProgress(targetId ?? '')
  // 无 targetId 时常驻：非阅读页没有「顶部」概念，按钮始终可用
  const visible = targetId ? percent > SHOW_THRESHOLD : true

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
      aria-hidden={!visible}
      tabIndex={visible ? undefined : -1}
      className={cn(
        'group text-meta inline-flex items-center gap-2 rounded-[var(--radius-sm)] text-left text-[var(--text-secondary)] transition-colors duration-[var(--duration-fast)] hover:text-[var(--text-heading)] focus-visible:outline focus-visible:outline-offset-[var(--focus-ring-offset)] focus-visible:outline-[var(--focus-ring-color)]',
        // 显隐：全局动效变量，与悬浮操作组同一节奏；隐藏时同时摘出可聚焦树
        targetId &&
          cn(
            'transition-[opacity,transform] duration-[var(--duration-base)] motion-safe:ease-[var(--ease-out-soft)]',
            visible
              ? 'pointer-events-auto translate-y-0 opacity-100'
              : 'pointer-events-none translate-y-1 opacity-0',
          ),
        className,
      )}
      aria-label={label ?? t(locale, 'action.backToTop')}
    >
      <i aria-hidden="true" className={cn('size-[0.875rem]', 'i-mingcute-arrow-up-circle-line')} />
      <span>{label ?? t(locale, 'action.backToTop')}</span>
    </button>
  )
}