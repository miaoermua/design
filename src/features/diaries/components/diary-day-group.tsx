import { IndexRailLabel, IndexSection } from '@/components/ui/index-grid'
import type { DiaryDayGroup } from '@/lib/api'
import { formatWeekday, getDateParts } from '@/lib/utils/date'
import { DiaryEntry } from './diary-entry'

interface DiaryDayGroupViewProps {
  group: DiaryDayGroup
  timeZone: string
}

/**
 * 一天 = 一节，落在编辑索引栅格里。
 *
 * 左轨是这一天的日期：主标签 `MM.DD`（与首页区块标题同档），
 * 次级一行「星期」。≥lg 吸顶，<lg 横排在条目上方。
 * 日期因此只在左轨出现一次，条目自己的元信息行只留时刻与当日状态——
 * 不再每条重复一遍完整日期。
 *
 * **年份不在这里**：时间线已经按年份分节，年份由 `DiaryYearRule` 给出。
 * 天分组的左轨再写一遍年份，会让同一年在每一节重复十几次。
 *
 * 日期标签就是这一节的 h2：读屏用户仍然可以按天跳读。
 */
export function DiaryDayGroupView({ group, timeZone }: DiaryDayGroupViewProps) {
  const first = group.items[0]
  const headingId = `diary-day-${group.date}`
  const parts = first ? getDateParts(first.publishedAt, timeZone) : null

  return (
    <IndexSection
      stickyRail
      aria-labelledby={headingId}
      rail={
        <IndexRailLabel
          id={headingId}
          title={parts ? `${parts.month}.${parts.day}` : group.date}
          dateTime={group.date}
          sub={first ? formatWeekday(first.publishedAt, timeZone) : null}
        />
      }
    >
      {/* ≥lg 下移 4px：左轨日期字号更大，标题要压到同一条基线上 */}
      <div className="flex flex-col gap-10 lg:pt-1">
        {group.items.map((diary) => (
          <DiaryEntry key={diary.id} diary={diary} timeZone={timeZone} />
        ))}
      </div>
    </IndexSection>
  )
}
