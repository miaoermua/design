import type { Metadata } from 'next'
import { SearchTrigger } from '@/components/layout/search-trigger'
import { Container } from '@/components/ui/container'
import { EmptyState } from '@/components/ui/empty-state'
import { IndexPageHeader, IndexRailLabel, IndexSection } from '@/components/ui/index-grid'
import { isFeatureEnabled } from '@/core/registry/features'
import { requireFeature } from '@/core/registry/guard'
import { ArchiveSection, ExploreTabs, buildYears, type ExploreTab } from '@/features/explore'
import { ArchiveFilter, type ArchiveFilterType } from '@/features/explore/components/archive-filter'
import { CategoryNoteList, TagNoteList } from '@/features/taxonomy'
import { getSiteTimezone, getTimeline, listCategories, listTags } from '@/lib/api'
import { toContentLang } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  return {
    title: t(locale, 'explore.title'),
    description: t(locale, 'explore.pageDescription'),
  }
}

interface ExplorePageProps {
  searchParams: Promise<{ tab?: string; type?: string; memory?: string }>
}

/** 归一化 Tab 参数：未知值一律回到归档，避免出现空白面板 */
function toTab(value: string | undefined): ExploreTab {
  if (value === 'tags' || value === 'categories') return value
  return 'archives'
}

/** 归一化类型筛选参数 */
function toFilter(type?: string, memory?: string): ArchiveFilterType {
  if (memory === '1') return 'memory'
  if (type === 'post') return 'post'
  if (type === 'note') return 'note'
  return 'all'
}

export default async function ExplorePage({ searchParams }: ExplorePageProps) {
  requireFeature('archives')

  const [params, locale] = await Promise.all([searchParams, getLocale()])
  const active = toTab(params.tab)
  const filter = toFilter(params.type, params.memory)

  const timeZone = getSiteTimezone()

  // 两个分区的数据都在服务端取：切换 Tab 不再是「再请求一次」
  // 时间线只回标题，但标题也是内容，`?lang=` 必须跟着走
  const [timeline, tags, categories] = await Promise.all([
    getTimeline({ lang: toContentLang(locale) }),
    listTags(),
    listCategories(),
  ])

  // 按筛选类型过滤时间线数据
  const filteredArticles = filter === 'note' || filter === 'memory' ? [] : timeline.articles
  const filteredDiaries =
    filter === 'post'
      ? []
      : filter === 'memory'
        ? timeline.diaries.filter((d) => d.bookmark)
        : timeline.diaries

  const years = buildYears(filteredArticles, filteredDiaries, timeZone)
  const total = filteredArticles.length + filteredDiaries.length
  const sortedTags = [...tags].sort(
    (a, b) => (b.count ?? 0) - (a.count ?? 0) || a.name.localeCompare(b.name, 'zh-CN'),
  )

  return (
    <Container>
      <IndexPageHeader kicker={t(locale, 'explore.title')} title={t(locale, 'explore.heading')} />

      <ExploreTabs
        active={active}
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
            active={filter}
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
          <section aria-labelledby="explore-archives-heading">
            <h2 id="explore-archives-heading" className="sr-only">
              {t(locale, 'explore.archivesTitle')}
            </h2>
            <ArchiveSection years={years} total={total} idPrefix="explore-year" locale={locale} />
          </section>
        }
        tags={
          <IndexSection
            aria-labelledby="explore-tags-heading"
            rail={
              <IndexRailLabel
                id="explore-tags-heading"
                title={t(locale, 'explore.tags')}
                sub={String(sortedTags.length)}
              />
            }
          >
            {sortedTags.length > 0 ? (
              <TagNoteList tags={sortedTags} className="lg:pt-2" locale={locale} />
            ) : (
              <EmptyState
                title={t(locale, 'explore.noTags')}
                description={t(locale, 'explore.noTagsHint')}
              />
            )}
          </IndexSection>
        }
        categories={
          <IndexSection
            aria-labelledby="explore-categories-heading"
            rail={
              <IndexRailLabel
                id="explore-categories-heading"
                title={t(locale, 'explore.categories')}
                sub={String(categories.length)}
              />
            }
          >
            {categories.length > 0 ? (
              <CategoryNoteList categories={categories} className="lg:pt-2" locale={locale} />
            ) : (
              <EmptyState
                title={t(locale, 'explore.noCategories')}
                description={t(locale, 'explore.noCategoriesHint')}
              />
            )}
          </IndexSection>
        }
      />
    </Container>
  )
}
