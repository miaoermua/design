import { PageHeader } from '@/components/ui/page-header'
import { SkeletonPage, SkeletonText } from '@/components/ui/skeleton'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

/** 每张便利贴的正文行数：一言长短不一，瀑布流本来就参差 */
const LINES = [2, 1, 3, 1, 2, 1, 2, 3, 1, 1, 2, 1]

export default async function Loading() {
  const locale = await getLocale()

  return (
    <SkeletonPage>
      <PageHeader
        title={t(locale, 'says.heading')}
        meta={<SkeletonText className="meta" width="4rem" />}
      />
      <div className="say-wall columns-1 gap-4 sm:columns-2 lg:columns-3">
        {LINES.map((lines, index) => (
          <div key={index} className="mb-4 break-inside-avoid">
            <div className="say-note" style={{ backgroundColor: 'var(--surface-raised)' }}>
              <div className="text-body">
                {Array.from({ length: lines }, (_, line) => (
                  <SkeletonText key={line} width={line === lines - 1 ? '62%' : '100%'} />
                ))}
              </div>
              <div className="say-note__foot">
                <SkeletonText width="4rem" />
                <SkeletonText width="3rem" />
              </div>
            </div>
          </div>
        ))}
      </div>
    </SkeletonPage>
  )
}
