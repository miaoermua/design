import { PageHeader } from '@/components/ui/page-header'
import { SkeletonPage, SkeletonText } from '@/components/ui/skeleton'
import { TagNoteListSkeleton } from '@/features/taxonomy'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

export default async function Loading() {
  const locale = await getLocale()

  return (
    <SkeletonPage>
      <PageHeader
        kicker={t(locale, 'tags.kicker')}
        title={t(locale, 'tags.heading')}
        description={t(locale, 'tags.description')}
        meta={<SkeletonText className="meta" width="8rem" />}
      />
      <h2 className="meta rounded-rule-bottom border-b border-[var(--edge)] pb-3">
        {t(locale, 'tags.sectionTags')}
      </h2>
      <TagNoteListSkeleton className="mt-5" />
    </SkeletonPage>
  )
}
