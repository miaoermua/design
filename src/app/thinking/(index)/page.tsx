import type { Metadata } from 'next'
import Link from 'next/link'
import { Container } from '@/components/ui/container'
import { EmptyState } from '@/components/ui/empty-state'
import { iconClass } from '@/components/ui/icons'
import { INDEX_CONTENT_OFFSET, IndexPageHeader } from '@/components/ui/index-grid'
import { LIST_PAGE_SIZE } from '@/core/config/site'
import { isFeatureEnabled } from '@/core/registry/features'
import { requireFeature } from '@/core/registry/guard'
import { ThinkingItem } from '@/features/thinking'
import { getCommentOptions, getSiteTimezone, listThinking } from '@/lib/api'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { THINKING_PATH } from '@/lib/routes'
import { cn } from '@/lib/utils/cn'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  return {
    title: t(locale, 'thinking.title'),
    description: t(locale, 'thinking.description'),
    alternates: { canonical: THINKING_PATH },
  }
}

interface ThinkingPageProps {
  searchParams: Promise<{ before?: string }>
}

/**
 * 思考列表。
 *
 * 翻页用后端的 `before` 游标，没有页码也没有总数；往回走交给浏览器的后退，
 * 另给一条「回到最新」。游标不是数字 id 时按第一页处理，不把它发给后端。
 */
export default async function ThinkingPage({ searchParams }: ThinkingPageProps) {
  requireFeature('thinking')

  const { before: rawBefore } = await searchParams
  const before = rawBefore && /^\d{1,20}$/.test(rawBefore) ? rawBefore : undefined
  const commentsEnabled = isFeatureEnabled('comments')
  const [locale, { items, nextCursor }, commentOptions] = await Promise.all([
    getLocale(),
    listThinking({ before, size: LIST_PAGE_SIZE }),
    commentsEnabled ? getCommentOptions() : null,
  ])
  const comments =
    commentOptions && !commentOptions.disabled ? { allowGuest: commentOptions.allowGuest } : null
  const timeZone = getSiteTimezone()

  return (
    <Container width="list" className="thinking-shell">
      <IndexPageHeader
        title={t(locale, 'thinking.heading')}
        description={t(locale, 'thinking.description')}
      />

      {items.length > 0 ? (
        <div className="thinking-list">
          {items.map((thinking) => (
            <ThinkingItem
              key={thinking.id}
              thinking={thinking}
              timeZone={timeZone}
              likeEnabled={isFeatureEnabled('interactions')}
              comments={comments}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title={t(locale, 'thinking.emptyTitle')}
          description={t(locale, before ? 'thinking.emptyEnd' : 'thinking.emptyHint')}
        />
      )}

      {before || nextCursor ? (
        <nav
          aria-label={t(locale, 'pagination.label')}
          className={cn(
            'text-small mt-[var(--spacing-section)] flex justify-between gap-4 text-[var(--text-secondary)]',
            INDEX_CONTENT_OFFSET,
          )}
        >
          {before ? (
            <Link href={THINKING_PATH} className="link-quiet inline-flex items-center gap-1">
              <i aria-hidden="true" className={iconClass('previous', 'size-[0.95em]')} />
              {t(locale, 'thinking.latest')}
            </Link>
          ) : null}
          {nextCursor ? (
            <Link
              href={`${THINKING_PATH}?before=${nextCursor}`}
              rel="next"
              className="link-quiet ml-auto inline-flex items-center gap-1"
            >
              {t(locale, 'thinking.older')}
              <i aria-hidden="true" className={iconClass('next', 'size-[0.95em]')} />
            </Link>
          ) : null}
        </nav>
      ) : null}
    </Container>
  )
}
