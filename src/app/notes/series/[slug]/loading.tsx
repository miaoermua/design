import { SkeletonBlock, SkeletonPage, SkeletonText } from '@/components/ui/skeleton'
import { DiaryTimelineSkeleton } from '@/features/diaries'

/** 专栏页头是「图标 + 名称 + 导语」，时间线条目只有标题与元信息 */
export default function Loading() {
  return (
    <SkeletonPage>
      <header className="pt-12 pb-12 sm:pt-16">
        <div className="flex items-center gap-4">
          <SkeletonBlock className="h-20 w-20 shrink-0 rounded-[var(--radius-lg)]" />
          <div className="min-w-0">
            <h1 className="text-pageheading">
              <SkeletonText width="8rem" />
            </h1>
            <SkeletonText className="text-small mt-1" width="11rem" />
          </div>
        </div>
        <SkeletonText className="meta mt-5" width="9rem" />
        <div className="prose prose--compact mt-3">
          <SkeletonText width="12rem" />
        </div>
      </header>
      <DiaryTimelineSkeleton className="mt-2" />
    </SkeletonPage>
  )
}
