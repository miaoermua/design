import { PageHeader } from '@/components/ui/page-header'
import { SkeletonPage, SkeletonText } from '@/components/ui/skeleton'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

const ROWS = 4

export default async function Loading() {
  const locale = await getLocale()

  return (
    <SkeletonPage>
      <PageHeader
        kicker={t(locale, 'categories.kicker')}
        title={t(locale, 'categories.heading')}
        description={t(locale, 'categories.description')}
        meta={<SkeletonText className="meta" width="5rem" />}
      />
      <div className="rounded-rule-top rounded-rule-strong rounded-rule-list divide-y divide-dashed divide-[var(--edge)] border-t border-dashed border-[var(--edge-strong)]">
        {Array.from({ length: ROWS }, (_, index) => (
          <div key={index} className="flex items-baseline justify-between gap-4 py-5">
            <SkeletonText className="text-title" width={index % 2 ? '4rem' : '6rem'} />
            <SkeletonText className="meta" width="2.5rem" />
          </div>
        ))}
      </div>
    </SkeletonPage>
  )
}
