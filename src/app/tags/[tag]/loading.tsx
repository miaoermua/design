import { PageHeader } from '@/components/ui/page-header'
import { SkeletonPage, SkeletonText } from '@/components/ui/skeleton'
import { ArticleRowSkeleton } from '@/features/articles'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

const ROWS = 6

/** 标签页的行没有正文概览，行间是虚线 */
export default async function Loading() {
  const locale = await getLocale()

  return (
    <SkeletonPage>
      <PageHeader
        kicker={t(locale, 'tags.kicker')}
        title={<SkeletonText width="9rem" />}
        description={<SkeletonText width="12rem" />}
        meta={<SkeletonText width="5rem" />}
      />
      <div className="rounded-rule-top rounded-rule-strong rounded-rule-list divide-y divide-dashed divide-[var(--edge)] border-t border-dashed border-[var(--edge-strong)]">
        {Array.from({ length: ROWS }, (_, index) => (
          <ArticleRowSkeleton key={index} index={index} />
        ))}
      </div>
    </SkeletonPage>
  )
}
