import { IndexSection } from '@/components/ui/index-grid'
import { SkeletonText } from '@/components/ui/skeleton'

/** 每条的正文末行宽度；长短不一，和真实的短想法一样 */
const LAST_LINES = [['100%', '46%'], ['62%'], ['38%'], ['100%', '72%'], ['54%']]

export function ThinkingListSkeleton() {
  return (
    <div className="thinking-list">
      {LAST_LINES.map((lines, index) => (
        <IndexSection
          key={index}
          as="div"
          className="max-lg:gap-y-2"
          rail={
            <div className="meta thinking__time">
              <SkeletonText width="4.5rem" />
            </div>
          }
        >
          <div className="prose">
            {lines.map((width, line) => (
              <SkeletonText key={line} width={width} className="mt-0!" />
            ))}
          </div>
          <div className="thinking__actions">
            <span className="thinking__action">
              <SkeletonText width="2rem" />
            </span>
            <span className="thinking__action">
              <SkeletonText width="2rem" />
            </span>
          </div>
        </IndexSection>
      ))}
    </div>
  )
}
