import { IndexPageHeader } from '@/components/ui/index-grid'
import { SkeletonPage } from '@/components/ui/skeleton'
import { ThinkingListSkeleton } from '@/features/thinking'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

export default async function Loading() {
  const locale = await getLocale()

  return (
    <SkeletonPage width="list" className="thinking-shell">
      <IndexPageHeader
        title={t(locale, 'thinking.heading')}
        description={t(locale, 'thinking.description')}
      />
      <ThinkingListSkeleton />
    </SkeletonPage>
  )
}
