import { Container } from '@/components/ui/container'
import { INDEX_GRID } from '@/components/ui/index-grid'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

/**
 * 服务端渲染的加载骨架：不使用全局 spinner，保持版面稳定。
 *
 * 只挂在**不会 404** 的路由上（tags/search/about/friends，
 * 以及 articles/diaries/explore/projects/says/categories 这些列表页）。
 * 纯重定向路由（`/notes`、`/archives`）一律不挂：有 Suspense 边界时
 * 重定向会降级成 200 + `<meta refresh>`，拿不到真正的 3xx。
 *
 * **详情页刻意不挂**。根级或详情段的 `loading.tsx` 会让响应立刻开始流式输出，
 * 于是 `notFound()` 只能在状态码 200 之后才渲染出来，硬 404 变成软 404 ——
 * 对爬虫与订阅者都是错误信号。宁可详情页多等一会儿白屏，也不要错误的 200。
 *
 * `variant` 只描述**骨架的形状**，不引入第二套视觉：
 *   - `rows`（默认）      标题 + 若干条「元信息 / 标题 / 摘要」行，服务列表页
 *   - `rows-excerpt`      rows 的带摘要行版：标题（rowtitle）→ 摘要 → 元信息，
 *                         与 `ArticleRow withExcerpt` 的真实行 1:1 对齐，
 *                         服务 /tags/[tag]、/categories/[slug]
 *   - `timeline-years`    每年一条横贯版心的年份线，线下挂天分组
 *                         （左轨日期 + 标题 → 摘要 → 元信息），
 *                         服务 /notes/list 与 /notes/series/[slug]
 */
interface PageLoadingProps {
  variant?: 'rows' | 'rows-excerpt' | 'timeline-years'
  rows?: number
  /** 与真实页面同一个 Container 宽度，避免骨架 → 内容时壳宽度跳变 */
  width?: 'wide' | 'list'
}

/** 年份分节里每组的条目数（一组 = 一天，放两篇日记足够读出层级） */
const YEARS_GROUP_ROWS = 2

export async function PageLoading({ variant = 'rows', rows = 4, width }: PageLoadingProps) {
  const locale = await getLocale()
  const excerpt = variant === 'rows-excerpt'
  const byYear = variant === 'timeline-years'

  const header = (
    <>
      <span className="sr-only">{t(locale, 'state.loading')}</span>
      <div className="h-3 w-16 bg-[var(--surface-sunk)]" />
      <div className="mt-5 h-9 w-2/3 bg-[var(--surface-sunk)]" />
      <div className="mt-3 h-3 w-1/2 bg-[var(--surface-sunk)]" />
    </>
  )

  if (byYear) {
    return (
      <Container width={width}>
        <div className="animate-pulse pt-16 pb-8" aria-busy="true" aria-live="polite">
          {header}
          <div className="mt-12 flex flex-col">
            {Array.from({ length: 2 }, (_, yearIndex) => (
              /* 首年 mt-4、其后 --spacing-section，与真实分节一致 */
              <section
                key={yearIndex}
                className={yearIndex === 0 ? 'mt-4' : 'mt-[var(--spacing-section)]'}
              >
                {/* 年份线横贯版心：年份 + 篇数两个锚点 */}
                <div className="flex items-baseline justify-between border-b border-[var(--edge)] pb-3">
                  <div className="h-5 w-14 bg-[var(--surface-sunk)]" />
                  <div className="h-3 w-10 bg-[var(--surface-sunk)]" />
                </div>
                {/* 年内的天分组：间距与栅格同真实页面，左轨 --rail-home */}
                <div className="mt-10 flex flex-col gap-12 lg:mt-12 lg:gap-16">
                  {Array.from({ length: YEARS_GROUP_ROWS }, (_, groupIndex) => (
                    <div key={groupIndex} className={INDEX_GRID}>
                      <div className="h-5 w-14 bg-[var(--surface-sunk)]" />
                      <div className="space-y-3">
                        <div className="h-5 w-1/2 bg-[var(--surface-sunk)]" />
                        <div className="h-3 w-full max-w-[36rem] bg-[var(--surface-sunk)]" />
                        <div className="h-2.5 w-40 bg-[var(--surface-sunk)]" />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </Container>
    )
  }

  return (
    <Container width={width}>
      <div className="animate-pulse pt-16 pb-8" aria-busy="true" aria-live="polite">
        {header}
        <div className="rounded-rule-top mt-12 space-y-6 border-t border-dashed border-[var(--edge)] pt-8">
          {Array.from({ length: rows }, (_, index) => (
            <div key={index}>
              <div className="space-y-3">
                {excerpt ? (
                  <>
                    <div className="h-5 w-3/4 bg-[var(--surface-sunk)]" />
                    <div className="h-3 w-full max-w-[36rem] bg-[var(--surface-sunk)]" />
                    <div className="h-2.5 w-40 bg-[var(--surface-sunk)]" />
                  </>
                ) : (
                  <>
                    <div className="h-2.5 w-20 bg-[var(--surface-sunk)]" />
                    <div className="h-5 w-3/4 bg-[var(--surface-sunk)]" />
                    <div className="h-3 w-full max-w-[36rem] bg-[var(--surface-sunk)]" />
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </Container>
  )
}
