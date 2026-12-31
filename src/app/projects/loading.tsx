import { PageHeader } from '@/components/ui/page-header'
import { SkeletonBlock, SkeletonPage, SkeletonText } from '@/components/ui/skeleton'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

const CARDS = 6

export default async function Loading() {
  const locale = await getLocale()

  return (
    <SkeletonPage>
      <PageHeader
        title={t(locale, 'projects.heading')}
        meta={<SkeletonText className="meta" width="4rem" />}
      />
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: CARDS }, (_, index) => (
          <div
            key={index}
            className="flex flex-col overflow-hidden rounded-[var(--radius-md)] bg-[var(--surface-raised)] shadow-[var(--shadow-raise)]"
          >
            <div className="rounded-rule-bottom flex items-center gap-3 border-b border-[var(--edge)] px-5 py-4">
              <SkeletonBlock className="size-10 shrink-0 rounded-full" />
              <SkeletonText className="text-small" width={index % 2 ? '6rem' : '8rem'} />
            </div>
            <div className="flex flex-1 flex-col px-5 py-4">
              <div className="text-caption flex-1 leading-relaxed">
                <SkeletonText width="100%" />
              </div>
              <div className="text-meta mt-4">
                <SkeletonBlock className="h-[calc(1lh+0.5rem+2px)] w-20 rounded-full" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </SkeletonPage>
  )
}
