import Link from 'next/link'
import { SearchTrigger } from '@/components/layout/search-trigger'
import type { Tag } from '@/lib/api'
import type { Locale } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'
import { tagPath } from '@/lib/routes'

export function ArticleSidebar({
  tags,
  locale,
  searchEnabled,
  taxonomyEnabled,
  exploreEnabled,
}: {
  tags: Tag[]
  locale: Locale
  searchEnabled: boolean
  taxonomyEnabled: boolean
  exploreEnabled: boolean
}) {
  const popularTags = [...tags]
    .sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || a.name.localeCompare(b.name, locale))
    .slice(0, 12)

  if (!searchEnabled && (!taxonomyEnabled || popularTags.length === 0)) return null

  return (
    <aside
      aria-label={t(locale, 'tags.sectionTags')}
      className="rounded-[var(--radius-md)] border border-[var(--edge)] bg-[var(--surface-raised)] p-5 sm:p-6"
    >
      {searchEnabled ? <SearchTrigger label={t(locale, 'search.submit')} /> : null}
      {taxonomyEnabled && popularTags.length > 0 ? (
        <div className={searchEnabled ? 'rounded-rule-top mt-4 border-t border-[var(--edge)] pt-5' : undefined}>
          <h2 className="meta mb-3">{t(locale, 'tags.sectionTags')}</h2>
          <ul className="flex flex-wrap gap-2">
            {popularTags.map((tag) => (
              <li key={tag.name}>
                <Link
                  href={tagPath(tag.name)}
                  aria-label={tag.count !== null ? `${tag.name} (${tag.count})` : tag.name}
                  className="text-small inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--edge)] bg-[var(--surface-sunk)] px-2 py-1 text-[var(--text-heading)] transition-colors hover:border-[var(--edge-strong)] hover:text-[var(--accent-strong)]"
                >
                  {tag.name}
                  {tag.count !== null ? (
                    <span className="text-[var(--text-secondary)]">({tag.count})</span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
          {exploreEnabled ? (
            <Link
              href="/explore?tab=tags"
              className="text-small mt-5 inline-block text-[var(--text-secondary)] underline underline-offset-4 hover:text-[var(--accent-strong)]"
            >
              {t(locale, 'category.allTags')}
            </Link>
          ) : null}
        </div>
      ) : null}
    </aside>
  )
}
