import { PageHeader } from '@/components/ui/page-header'
import { SkeletonPage, SkeletonText } from '@/components/ui/skeleton'
import { ArticleRowSkeleton } from '@/features/articles'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

const ROWS = 6

export default async function Loading() {
  const locale = await getLocale()

  return (
    <SkeletonPage width="list">
      <PageHeader
        kicker={t(locale, 'categories.kicker')}
        title={<SkeletonText width="6rem" />}
        description={<SkeletonText width="12rem" />}
      />
      <div className="flex flex-col gap-4">
        {Array.from({ length: ROWS }, (_, index) => (
          <ArticleRowSkeleton key={index} index={index} withExcerpt />
        ))}
      </div>
    </SkeletonPage>
  )
}
