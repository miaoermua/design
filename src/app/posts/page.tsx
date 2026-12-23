import type { Metadata } from 'next'
import { Container } from '@/components/ui/container'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { Pagination } from '@/components/ui/pagination'
import { LIST_PAGE_SIZE } from '@/core/config/site'
import { isFeatureEnabled } from '@/core/registry/features'
import { requireFeature } from '@/core/registry/guard'
import { ArticleRow } from '@/features/articles'
import { ArticleSidebar } from '@/features/articles/components/article-sidebar'
import { toContentLang } from '@/lib/i18n/config'
import { t, tf } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { getSiteTimezone, listArticleIndex, listTags } from '@/lib/api'
import { pageHref } from '@/lib/routes'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  return {
    title: t(locale, 'articles.title'),
    description: t(locale, 'articles.description'),
  }
}

interface PostsPageProps {
  searchParams: Promise<{ page?: string }>
}

export default async function PostsPage({ searchParams }: PostsPageProps) {
  requireFeature('articles')

  const { page: pageParam } = await searchParams
  const page = Math.max(1, Number.parseInt(pageParam ?? '1', 10) || 1)
  const timeZone = getSiteTimezone()
  const locale = await getLocale()
  const taxonomyEnabled = isFeatureEnabled('taxonomy')
  const searchEnabled = isFeatureEnabled('search')
  const [{ pinned, result, total }, tags] = await Promise.all([
    listArticleIndex({ page, size: LIST_PAGE_SIZE, lang: toContentLang(locale) }),
    taxonomyEnabled ? listTags().catch(() => []) : Promise.resolve([]),
  ])

  return (
    <Container>
      <PageHeader title={t(locale, 'articles.heading')} />

      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-x-16">
        {page === 1 && pinned.length > 0 ? (
          <section
            aria-label={t(locale, 'article.pinned')}
            className="flex min-w-0 flex-col gap-4 lg:col-start-1 lg:row-start-1"
          >
            {pinned.map((article) => (
              <div
                key={article.id}
                className="rounded-[var(--radius-md)] border border-[var(--edge)] bg-[var(--surface-raised)] p-5 transition-shadow duration-[var(--duration-base)] hover:shadow-[0_2px_16px_rgb(var(--shadow-color)/0.05)] sm:p-6 lg:-mx-[calc(1.5rem+1px)] [&>.article-row]:pt-3 [&>.article-row]:pb-0"
              >
                <p className="text-small font-medium text-[var(--accent-strong)]">
                  {t(locale, 'article.pinned')}
                </p>
                <ArticleRow article={article} timeZone={timeZone} withExcerpt locale={locale} />
              </div>
            ))}
          </section>
        ) : null}

        {/* 浏览辅助区与阅读辅助区（ReadingAside）同一套跟随规则：≥lg 吸顶 top-28，
            滚动时一直可见；栅格单元跨两行，sticky 在列表列高度范围内生效。 */}
        {searchEnabled || (taxonomyEnabled && tags.length > 0) ? (
          <div className="min-w-0 lg:sticky lg:top-28 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
            <ArticleSidebar
              tags={tags}
              locale={locale}
              searchEnabled={searchEnabled}
              taxonomyEnabled={taxonomyEnabled}
              exploreEnabled={isFeatureEnabled('archives')}
            />
          </div>
        ) : null}

        <section aria-label={t(locale, 'articles.title')} className="min-w-0 lg:col-start-1">
          <p className="meta rounded-rule-bottom border-b border-[var(--edge)] pb-4">
            {tf(locale, 'articles.count', { total })}
          </p>
          {result.items.length > 0 ? (
            <div className="flex flex-col">
              {result.items.map((article) => (
                <ArticleRow
                  key={article.id}
                  article={article}
                  timeZone={timeZone}
                  withExcerpt
                  hoverCard
                  locale={locale}
                />
              ))}
            </div>
          ) : page > 1 || pinned.length === 0 ? (
            <div className="pt-8">
              <EmptyState
                title={t(locale, 'articles.emptyTitle')}
                description={
                  total > 0
                    ? t(locale, 'articles.emptyOutOfRange')
                    : t(locale, 'articles.emptyNone')
                }
              />
            </div>
          ) : null}
          <Pagination
            pagination={{ ...result.pagination, total }}
            locale={locale}
            className="mt-12"
            buildHref={(target) => pageHref('/posts', target)}
          />
        </section>
      </div>
    </Container>
  )
}
