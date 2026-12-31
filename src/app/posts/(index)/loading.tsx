import { SearchTrigger } from '@/components/layout/search-trigger'
import { PageHeader } from '@/components/ui/page-header'
import { SkeletonBlock, SkeletonPage, SkeletonText } from '@/components/ui/skeleton'
import { isFeatureEnabled } from '@/core/registry/features'
import { ArticleRowSkeleton } from '@/features/articles'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

const ROWS = 6
/** 与 ArticleSidebar 的上限同为 12 枚 */
const TAG_WIDTHS = [5.5, 5, 4.75, 4, 4, 4.25, 3.5, 3.75, 4.75, 3.75, 6, 4.25]

/** 两栏：主列（置顶卡片 + 计数行 + 文章流）与 18rem 侧栏，栅格与页面同一组类 */
export default async function Loading() {
  const locale = await getLocale()
  const searchEnabled = isFeatureEnabled('search')
  const taxonomyEnabled = isFeatureEnabled('taxonomy')

  return (
    <SkeletonPage>
      <PageHeader title={t(locale, 'articles.heading')} />

      <div className="grid gap-x-12 gap-y-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-x-8">
        <div className="min-w-0 rounded-[var(--radius-md)] border border-[var(--edge)] bg-[var(--surface-raised)] p-5 sm:p-6 lg:col-start-1 lg:row-start-1 lg:-mx-[calc(1.5rem+1px)] [&>.article-row]:pt-3 [&>.article-row]:pb-0">
          <SkeletonText className="text-small" width="2rem" />
          <ArticleRowSkeleton withExcerpt />
        </div>

        {searchEnabled || taxonomyEnabled ? (
          <div className="min-w-0 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
            <div className="rounded-[var(--radius-sm)] border border-[var(--edge-hairline)] bg-[var(--surface-raised)] p-3">
              {searchEnabled ? <SearchTrigger label={t(locale, 'search.submit')} /> : null}
              {taxonomyEnabled ? (
                <div
                  className={
                    searchEnabled
                      ? 'rounded-rule-top mt-3 border-t border-[var(--edge-hairline)] pt-3 [--rounded-rule-color:var(--edge-hairline)]'
                      : undefined
                  }
                >
                  <div className="flex flex-wrap gap-2">
                    {TAG_WIDTHS.map((width, index) => (
                      <span key={index} className="text-meta" style={{ width: `${width}rem` }}>
                        <SkeletonBlock className="h-[calc(1lh+0.5rem+2px)]" />
                      </span>
                    ))}
                  </div>
                  {isFeatureEnabled('archives') ? (
                    <SkeletonText className="text-meta mx-2 mt-4 mb-1" width="3rem" />
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="min-w-0 lg:col-start-1">
          <div className="rounded-rule-bottom border-b border-[var(--edge)] pb-4">
            <SkeletonText className="meta" width="5rem" />
          </div>
          {Array.from({ length: ROWS }, (_, index) => (
            <ArticleRowSkeleton key={index} index={index} withExcerpt />
          ))}
        </div>
      </div>
    </SkeletonPage>
  )
}
