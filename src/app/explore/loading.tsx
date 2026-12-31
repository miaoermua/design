import { SearchTrigger } from '@/components/layout/search-trigger'
import { IndexPageHeader, IndexSection } from '@/components/ui/index-grid'
import { SkeletonPage, SkeletonText } from '@/components/ui/skeleton'
import { isFeatureEnabled } from '@/core/registry/features'
import { ExploreTabs } from '@/features/explore'
import { ArchiveFilter } from '@/features/explore/components/archive-filter'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

const YEARS = 6
const ENTRY_WIDTHS = ['46%', '62%', '38%', '55%', '70%', '42%', '58%', '34%', '50%', '64%']

/**
 * 页签、筛选便签与搜索入口都是固定文案，直接渲染真组件；只有时间线是占位条。
 * `loading.tsx` 拿不到查询参数，按默认的「归档」页签画。
 */
export default async function Loading() {
  const locale = await getLocale()

  return (
    <SkeletonPage width="list" className="explore-shell">
      <IndexPageHeader
        title={t(locale, 'explore.heading')}
        meta={<SkeletonText className="meta" width="10rem" />}
      />
      <ExploreTabs
        active="archives"
        label={t(locale, 'explore.modes')}
        labels={{
          archives: t(locale, 'explore.tabArchives'),
          tags: t(locale, 'explore.tabTags'),
          categories: t(locale, 'explore.tabCategories'),
        }}
        searchControl={
          isFeatureEnabled('search') ? (
            <SearchTrigger label={t(locale, 'search.submit')} className="explore-search" iconOnly />
          ) : null
        }
        archiveControls={
          <ArchiveFilter
            active="all"
            label={t(locale, 'explore.filterLabel')}
            labels={{
              all: t(locale, 'explore.filterAll'),
              post: t(locale, 'explore.filterPosts'),
              note: t(locale, 'explore.filterNotes'),
              memory: t(locale, 'explore.filterMemories'),
            }}
          />
        }
        archives={
          <>
            <div className="archive-year-index">
              {Array.from({ length: YEARS }, (_, index) => (
                <span key={index} className="archive-year-pill">
                  <SkeletonText width="3.5rem" />
                </span>
              ))}
            </div>
            <IndexSection
              as="div"
              className="mt-12"
              rail={
                <div className="flex items-baseline gap-3 lg:flex-col lg:items-start lg:gap-2">
                  <SkeletonText className="text-h2" width="3.25rem" />
                  <SkeletonText className="meta" width="2.5rem" />
                </div>
              }
            >
              <div className="flex flex-col gap-2">
                {ENTRY_WIDTHS.map((width, index) => (
                  <div key={index} className="archive-entry">
                    <span className="archive-entry__title min-w-0 flex-1">
                      <SkeletonText width={width} />
                    </span>
                    <SkeletonText className="meta" width="4.5rem" />
                  </div>
                ))}
              </div>
            </IndexSection>
          </>
        }
        tags={null}
        categories={null}
      />
    </SkeletonPage>
  )
}
