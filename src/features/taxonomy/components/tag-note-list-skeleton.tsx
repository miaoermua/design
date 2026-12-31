import { SkeletonBlock } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils/cn'

const WIDTHS = ['6rem', '7.5rem', '5rem', '8.5rem', '6.5rem', '5.5rem']
const COUNT = 24

/** 标签纸签的占位：排布同 `.tag-notes`，高度 = 一行标签 + 纸签上下内边距 */
export function TagNoteListSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('tag-notes text-body', className)}>
      {Array.from({ length: COUNT }, (_, index) => (
        <span key={index} style={{ width: WIDTHS[(index * 5 + (index >> 2)) % WIDTHS.length] }}>
          <SkeletonBlock className="h-[calc(1lh+0.5rem)]" />
        </span>
      ))}
    </div>
  )
}
