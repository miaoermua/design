import type { Metadata } from 'next'
import { Container } from '@/components/ui/container'
import { EmptyState } from '@/components/ui/empty-state'
import { INDEX_CONTENT_OFFSET, IndexPageHeader } from '@/components/ui/index-grid'
import { Pagination } from '@/components/ui/pagination'
import { LIST_PAGE_SIZE } from '@/core/config/site'
import { requireFeature } from '@/core/registry/guard'
import { ArticleRow } from '@/features/articles'
import { toContentLang } from '@/lib/i18n/config'
import { t, tf } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { getSiteTimezone, listArticles } from '@/lib/api'
import { pageHref } from '@/lib/routes'
import { cn } from '@/lib/utils/cn'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  return {
    title: t(locale, 'articles.title'),
    description: t(locale, 'articles.description'),
  }
}

/**
 * 文章列表：编辑索引栅格的页头 + 内容列里的一条连续列表。
 *
 * 博文**不按年份分组**：文章是主题性的，读者按标题与摘要挑，不按「哪一年写的」挑；
 * 年份只作为每行元信息里的日期出现。年份分组只留给日记（按天的时间流）与探索归档。
 * 列表整体落在内容列（让出左轨），与页头标题、首页文章索引同一条左缘。
 */
interface ArticlesPageProps {
  searchParams: Promise<{ page?: string }>
}

export default async function ArticlesPage({ searchParams }: ArticlesPageProps) {
  requireFeature('articles')

  const { page: pageParam } = await searchParams
  const page = Math.max(1, Number.parseInt(pageParam ?? '1', 10) || 1)
  const timeZone = getSiteTimezone()
  const locale = await getLocale()

  const result = await listArticles({
    page,
    size: LIST_PAGE_SIZE,
    sortBy: 'createdAt',
    sortOrder: -1,
    // 列表里的标题与摘要同样是后端内容，跟随界面语言
    lang: toContentLang(locale),
  })

  return (
    <Container>
      <IndexPageHeader
        kicker={t(locale, 'articles.kicker')}
        title={t(locale, 'articles.heading')}
        description={t(locale, 'articles.description')}
        meta={
          <p className="meta">
            {tf(locale, 'meta.listSummary', {
              total: result.pagination.total,
              page: result.pagination.page,
              pages: result.pagination.totalPages,
            })}
          </p>
        }
      />

      {result.items.length > 0 ? (
        /* 行自带 py-6：首行去掉上内边距，让第一条标题与页头之间只隔页头自己的留白 */
        <div className={cn('flex flex-col [&>article:first-child]:pt-0', INDEX_CONTENT_OFFSET)}>
          {result.items.map((article) => (
            <ArticleRow
              key={article.id}
              article={article}
              timeZone={timeZone}
              withExcerpt
              locale={locale}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title={t(locale, 'articles.emptyTitle')}
          description={
            result.pagination.total > 0
              ? t(locale, 'articles.emptyOutOfRange')
              : t(locale, 'articles.emptyNone')
          }
        />
      )}

      <Pagination
        pagination={result.pagination}
        locale={locale}
        className={cn('mt-16', INDEX_CONTENT_OFFSET)}
        buildHref={(target) => pageHref('/articles', target)}
      />
    </Container>
  )
}
