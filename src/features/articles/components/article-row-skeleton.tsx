import { SkeletonText } from '@/components/ui/skeleton'

const TITLE_WIDTHS = ['58%', '42%', '66%', '50%', '36%', '61%']

interface ArticleRowSkeletonProps {
  index?: number
  withExcerpt?: boolean
}

/** `ArticleRow` 的占位：标题 → 摘要 → 元信息，内边距与间距同真实行 */
export function ArticleRowSkeleton({ index = 0, withExcerpt = false }: ArticleRowSkeletonProps) {
  return (
    <div className="article-row py-6">
      <SkeletonText className="text-rowtitle" width={TITLE_WIDTHS[index % TITLE_WIDTHS.length]} />
      {withExcerpt ? (
        <SkeletonText className="text-small mt-3 max-w-[var(--measure-copy)]" width="100%" />
      ) : null}
      <SkeletonText className="meta mt-3" width="14rem" />
    </div>
  )
}
