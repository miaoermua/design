import { IndexPageHeader } from '@/components/ui/index-grid'
import { SkeletonBlock, SkeletonPage, SkeletonText } from '@/components/ui/skeleton'
import { DiaryTimelineSkeleton } from '@/features/diaries'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

export default async function Loading() {
  const locale = await getLocale()

  return (
    <SkeletonPage>
      <IndexPageHeader
        title={t(locale, 'diaries.heading')}
        meta={<SkeletonText className="meta" width="9rem" />}
      >
        {/* 专栏筛选条 */}
        <div className="text-small mt-6 flex gap-2 pb-1">
          {['3.75rem', '5.5rem', '3.75rem'].map((width, index) => (
            <span key={index} style={{ width }}>
              <SkeletonBlock className="h-[calc(1lh+0.5rem)] rounded-[var(--radius-full)]" />
            </span>
          ))}
        </div>
      </IndexPageHeader>
      <DiaryTimelineSkeleton className="mt-4" withPreview />
    </SkeletonPage>
  )
}
