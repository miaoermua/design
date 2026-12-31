import { IndexSection } from '@/components/ui/index-grid'
import { SkeletonBlock, SkeletonText } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils/cn'
import { ENTRY_GRID, ENTRY_GRID_COVER } from './diary-entry'

const DAYS = 4

interface DiaryTimelineSkeletonProps {
  /** 首个年份线的上边距，与所在页面一致 */
  className?: string
  /** 专栏接口不返回正文：专栏页没有摘要也没有照片 */
  withPreview?: boolean
}

/** 日记时间线的占位：一条年份线 + 若干「左轨日期 / 右侧条目」，栅格同真实页面 */
export function DiaryTimelineSkeleton({
  className,
  withPreview = false,
}: DiaryTimelineSkeletonProps) {
  return (
    <div className={className}>
      <div className="rounded-rule-bottom border-b border-[var(--edge)] pb-4">
        <div className="flex items-end justify-between gap-6">
          <div className="min-w-0">
            <SkeletonText className="meta" width="2.5rem" />
            <SkeletonText className="text-headline mt-1" width="4rem" />
          </div>
          <div className="pb-2">
            <SkeletonText className="meta" width="2.5rem" />
          </div>
        </div>
      </div>
      <div className="mt-10 flex flex-col gap-12 lg:mt-12 lg:gap-16">
        {Array.from({ length: DAYS }, (_, index) => (
          <IndexSection
            key={index}
            as="div"
            rail={
              <div className="flex items-baseline gap-3 lg:flex-col lg:items-start lg:gap-2">
                <SkeletonText className="text-h2" width="3.75rem" />
                <SkeletonText className="meta" width="2.5rem" />
              </div>
            }
          >
            <div className="lg:pt-1">
              <div className={cn(ENTRY_GRID, withPreview && ENTRY_GRID_COVER)}>
                <div className="min-w-0">
                  <SkeletonText className="text-rowtitle" width={index % 2 ? '38%' : '52%'} />
                  {withPreview ? (
                    <div className="text-body mt-3">
                      <SkeletonText width="100%" />
                      <SkeletonText width="100%" />
                      <SkeletonText width="64%" />
                    </div>
                  ) : null}
                </div>
                {withPreview ? (
                  <SkeletonBlock className="aspect-[4/3] w-full self-start lg:row-span-2" />
                ) : null}
                <SkeletonText
                  className="meta col-span-full lg:col-span-1 lg:col-start-1"
                  width="12rem"
                />
              </div>
            </div>
          </IndexSection>
        ))}
      </div>
    </div>
  )
}
