import { PageHeader } from '@/components/ui/page-header'
import { SkeletonBlock, SkeletonPage, SkeletonText } from '@/components/ui/skeleton'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

const CARDS = 9

/** 信封墙：列数由 `@container` 决定，卡片盒子用 `.friend-postcard` 本身，宽高自然一致 */
export default async function Loading() {
  const locale = await getLocale()

  return (
    <SkeletonPage className="@container">
      <PageHeader
        title={t(locale, 'friends.heading')}
        description={t(locale, 'friends.description')}
        meta={<SkeletonText className="meta" width="4rem" />}
      />
      <div className="grid grid-cols-1 justify-items-center gap-10 @min-[41.5rem]:grid-cols-[repeat(2,minmax(0,19.5rem))] @min-[41.5rem]:justify-center @min-[63.5rem]:grid-cols-[repeat(3,minmax(0,19.5rem))]">
        {Array.from({ length: CARDS }, (_, index) => (
          <div key={index} className="friend-postcard">
            <span className="friend-postcard__paper" />
            <SkeletonBlock className="size-[var(--pc-stamp)] [grid-area:stamp]" />
            <div className="friend-postcard__body">
              <SkeletonText className="friend-postcard__title" width={index % 2 ? '60%' : '80%'} />
              <SkeletonText className="friend-postcard__desc" width="100%" />
            </div>
          </div>
        ))}
      </div>
    </SkeletonPage>
  )
}
