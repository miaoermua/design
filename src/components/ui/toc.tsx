import type { TocItem } from '@/lib/content/markdown'
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'
import { cn } from '@/lib/utils/cn'
import { TocList } from './toc-list'

interface TocProps {
  items: TocItem[]
  /** 无障碍名称；由容器传入，缺省时按默认语言取「本文目录」 */
  label?: string
  locale?: Locale
  /** 布局类：容器有高度预算时传 `min-h-0 flex-1`（flex 链上的收缩与占满） */
  className?: string
}

/**
 * 文章目录：标题来自服务端渲染的 heading，高亮交给 TocList 增强。
 *
 * 只负责列表：标题属于容器（`ReadingAside` 提供标题行），不在这里重复画。
 * 手机端不再有正文内的折叠目录——目录的唯一入口是底部导航托盘，
 * 那里直接用 `TocList`，不经过本组件。
 */
export function Toc({ items, label, locale = DEFAULT_LOCALE, className }: TocProps) {
  if (items.length < 2) return null

  return (
    <nav
      aria-label={label ?? t(locale, 'toc.label')}
      className={cn('min-h-0 overflow-y-auto pb-1 [scrollbar-width:thin]', className)}
    >
      <TocList items={items} />
    </nav>
  )
}
