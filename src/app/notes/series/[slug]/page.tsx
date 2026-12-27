import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Container } from '@/components/ui/container'
import { EmptyState } from '@/components/ui/empty-state'
import { INDEX_CONTENT_OFFSET } from '@/components/ui/index-grid'
import { Pagination } from '@/components/ui/pagination'
import { LIST_PAGE_SIZE } from '@/core/config/site'
import { requireFeature } from '@/core/registry/guard'
import { DiaryDayGroupView, DiaryYearRule } from '@/features/diaries'
import {
  getSiteTimezone,
  getTopicBySlug,
  groupDiariesByDay,
  groupDiariesByYear,
  listDiariesByTopic,
} from '@/lib/api'
import { renderMarkdown } from '@/lib/content/markdown'
import { toContentLang } from '@/lib/i18n/config'
import { t, tf } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { noteSeriesPath, pageHref } from '@/lib/routes'
import { cn } from '@/lib/utils/cn'

/**
 * 日记专栏列表：`/notes/series/:slug`。
 *
 * 专栏在后端有独立 slug（如 `unboxing`），URL 直接使用 slug，
 * 不再把 topic id 暴露在地址栏（原 `/notes/list?topic=<id>`）。
 *
 * 流程：按 slug 反查 topic → 按 topic.id 取该专栏下的日记 → 按天/年份分组渲染。
 * 专栏不存在时直接 404，不偷偷退回「全部日记」。
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const locale = await getLocale()
  try {
    const topic = await getTopicBySlug(slug)
    if (!topic) return { title: t(locale, 'diaries.topicMissingTitle') }
    return {
      title: topic.name,
      description: t(locale, 'diaries.description'),
    }
  } catch {
    return { title: t(locale, 'diaries.topicMissingTitle') }
  }
}

interface SeriesPageProps {
  params: Promise<{ slug: string }>
  searchParams: Promise<{ page?: string }>
}

export default async function SeriesPage({ params, searchParams }: SeriesPageProps) {
  requireFeature('diaries')

  const { slug } = await params
  const { page: pageParam } = await searchParams
  const page = Math.max(1, Number.parseInt(pageParam ?? '1', 10) || 1)
  const timeZone = getSiteTimezone()
  const locale = await getLocale()

  const topic = await getTopicBySlug(slug)
  if (!topic) notFound()

  const result = await listDiariesByTopic(topic.id, {
    page,
    size: LIST_PAGE_SIZE,
    sortBy: 'createdAt',
    sortOrder: -1,
    lang: toContentLang(locale),
  })

  const groups = groupDiariesByDay(result.items, timeZone)
  const years = groupDiariesByYear(groups)
  // 同 Kami NoteTopic：introduce 是短导语，description 是可选的详细说明（Markdown）
  const descriptionHtml = topic.description
    ? (await renderMarkdown(topic.description, locale)).html
    : ''

  return (
    <Container width="list">
      <header className="pt-12 pb-12 sm:pt-16">
        <div className="flex items-center gap-4">
          {topic.icon ? (
            <img
              src={topic.icon}
              alt=""
              width={80}
              height={80}
              className="h-20 w-20 shrink-0 rounded-[var(--radius-lg)] object-cover"
            />
          ) : (
            <span
              aria-hidden="true"
              className="grid h-20 w-20 shrink-0 place-items-center rounded-[var(--radius-lg)] bg-[var(--note-ochre)] text-h2 font-sans font-semibold text-[var(--text-heading)]"
            >
              {[...topic.name][0] ?? ''}
            </span>
          )}
          <div className="min-w-0">
            <h1 className="text-pageheading font-sans text-[var(--text-heading)]">{topic.name}</h1>
            {topic.introduce ? (
              <p className="text-small mt-1 text-[var(--text-secondary)]">{topic.introduce}</p>
            ) : null}
          </div>
        </div>
        <p className="meta mt-5">
          {tf(locale, 'meta.listSummary', {
            total: result.pagination.total,
            page: result.pagination.page,
            pages: result.pagination.totalPages,
          })}
        </p>
        {descriptionHtml ? (
          <div
            className="prose prose--compact mt-3 text-[var(--text-secondary)]"
            dangerouslySetInnerHTML={{ __html: descriptionHtml }}
          />
        ) : null}
      </header>

      {years.length > 0 ? (
        <div className="flex flex-col">
          {years.map((year, yearIndex) => (
            <section
              key={year.year}
              aria-labelledby={`diary-year-${year.year}`}
              className={cn(yearIndex === 0 ? 'mt-2' : 'mt-[var(--spacing-section)]')}
            >
              <DiaryYearRule id={`diary-year-${year.year}`} year={year.year} count={year.count} />
              <div className="mt-12 flex flex-col gap-12">
                {year.days.map((group) => (
                  <DiaryDayGroupView key={group.date} group={group} timeZone={timeZone} />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState
          title={t(locale, 'diaries.emptyTopic')}
          description={t(locale, 'diaries.emptyTopicHint')}
        />
      )}

      <Pagination
        pagination={result.pagination}
        locale={locale}
        className={cn('mt-16', INDEX_CONTENT_OFFSET)}
        buildHref={(target) => pageHref(noteSeriesPath(slug), target)}
        prevLabel={t(locale, 'pagination.newer')}
        nextLabel={t(locale, 'pagination.older')}
      />
    </Container>
  )
}
