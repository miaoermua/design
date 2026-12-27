import { t, tf } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

interface DiaryYearRuleProps {
  year: string
  /** 这一年（当前页内）的日记篇数 */
  count: number
  /** 标题 id，供所属 section 的 aria-labelledby 指向 */
  id: string
}

/**
 * 年份线：时间线里一年一节的界标。
 *
 * 版式取自索引页的编辑栅格语言，但**不占左轨**——年份线是横贯整条版心的
 * 一道分节线，不是左轨里的一枚标签：左轨已经给了「天」，再放一个年份会
 * 与日期标签抢同一条对齐线。
 *
 * 结构自上而下：
 *   - `ANNO` 小标（`.meta`：13px、宽字距、次要色）
 *   - 年份（`text-headline`：比页头 `h1` 的 `text-pageheading` 低一档，
 *     不争主标题的层级），与右侧小字同基线
 *   - 右侧小字篇数（`.meta` 次要色），贴右缘
 *   - 下方一条发丝线，跨满版心
 *
 * 留白：上下各留 `--spacing-section`（`--space-11`），让年份线读成「翻页」
 * 而不是「列表里多了一行」。首个年份线不额外加顶部留白——页头已经给了。
 */
export async function DiaryYearRule({ year, count, id }: DiaryYearRuleProps) {
  const locale = await getLocale()

  return (
    <div className="rounded-rule-bottom border-b border-[var(--edge)] pb-4">
      <div className="flex items-end justify-between gap-6">
        <div className="min-w-0">
          <p className="meta">{t(locale, 'diaries.yearKicker')}</p>
          <h2
            id={id}
            className="text-headline mt-1 font-sans text-[var(--text-heading)] tabular-nums"
          >
            {year}
          </h2>
        </div>
        <p className="meta shrink-0 pb-2">{tf(locale, 'diaries.yearCount', { count })}</p>
      </div>
    </div>
  )
}
