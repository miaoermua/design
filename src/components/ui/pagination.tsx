import Link from 'next/link'
import type { Pagination as PaginationModel } from '@/lib/api'
import { iconClass } from '@/components/ui/icons'
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config'
import { t, tf } from '@/lib/i18n/dictionary'
import { cn } from '@/lib/utils/cn'

interface PaginationProps {
  pagination: PaginationModel
  /** 由调用方决定 URL 形状（保留现有查询参数） */
  buildHref: (page: number) => string
  locale?: Locale
  /** 覆写默认文案：日记列表用「更新的一页 / 更早的一页」表达时间方向 */
  prevLabel?: string
  nextLabel?: string
  className?: string
}

/**
 * 分页：只依赖后端返回的 hasNext/hasPrev 与 totalPage，
 * 不猜测总数、不生成超出范围的页码。
 */
export function Pagination({
  pagination,
  buildHref,
  locale = DEFAULT_LOCALE,
  prevLabel,
  nextLabel,
  className,
}: PaginationProps) {
  if (pagination.totalPages <= 1) return null

  const previous = prevLabel ?? t(locale, 'pagination.previous')
  const following = nextLabel ?? t(locale, 'pagination.next')
  const linkClass = 'link-quiet text-small text-[var(--text-secondary)]'
  const disabledClass = 'text-small text-[var(--text-tertiary)]'

  return (
    <nav
      aria-label={t(locale, 'pagination.label')}
      className={cn(
        'rounded-rule-top mt-10 flex items-center justify-between gap-4 border-t border-[var(--edge)] pt-5',
        className,
      )}
    >
      {pagination.hasPrev ? (
        <Link href={buildHref(pagination.page - 1)} rel="prev" className={cn(linkClass, 'inline-flex items-center gap-1')}>
          <i className={iconClass('previous', 'size-[0.95em]')} aria-hidden="true" />
          {previous}
        </Link>
      ) : (
        <span className={cn(disabledClass, 'inline-flex items-center gap-1')} aria-disabled="true">
          <i className={iconClass('previous', 'size-[0.95em]')} aria-hidden="true" />
          {previous}
        </span>
      )}

      <p className="meta">
        {tf(locale, 'pagination.position', {
          page: pagination.page,
          pages: pagination.totalPages,
        })}
        {pagination.total > 0 ? tf(locale, 'pagination.total', { total: pagination.total }) : null}
      </p>

      {pagination.hasNext ? (
        <Link href={buildHref(pagination.page + 1)} rel="next" className={cn(linkClass, 'inline-flex items-center gap-1')}>
          {following}
          <i className={iconClass('next', 'size-[0.95em]')} aria-hidden="true" />
        </Link>
      ) : (
        <span className={cn(disabledClass, 'inline-flex items-center gap-1')} aria-disabled="true">
          {following}
          <i className={iconClass('next', 'size-[0.95em]')} aria-hidden="true" />
        </span>
      )}
    </nav>
  )
}
