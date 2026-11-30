import Link from 'next/link'
import type { Diary } from '@/lib/api'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { notePath } from '@/lib/routes'
import { formatWeekday, getDateParts, toDateTimeAttr } from '@/lib/utils/date'
import { excerpt } from '@/lib/utils/text'

interface DiaryCardProps {
  diary: Diary
  timeZone: string
}

/**
 * 首页日记条目：日期戳 + 标题 + 两行摘要。
 *
 * 日记是按时间流动的内容，所以首页这里与 `/notes/list` 用同一种语言——
 * 日期先于标题：左侧一枚日期戳（`MM.DD` 衬线 + 「年 · 星期」），右侧标题与摘要。
 * 与首页文章索引（标题在前、日期贴右）刻意不同：文章按主题挑，日记按时间读。
 *
 * 不渲染完整 Markdown，只取纯文本摘要；受密码保护时不取摘要。
 */
export async function DiaryCard({ diary, timeZone }: DiaryCardProps) {
  const locale = await getLocale()
  const preview = diary.hasPassword ? null : excerpt(diary.content, 120)
  const chips = [diary.mood, diary.weather].filter((chip): chip is string => Boolean(chip))
  const { year, month, day } = getDateParts(diary.publishedAt, timeZone)

  return (
    <article className="diary-card grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-5 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-x-7">
      <p className="pt-0.5">
        <time
          dateTime={toDateTimeAttr(diary.publishedAt, timeZone)}
          className="text-h2 block font-serif leading-none text-[var(--text-heading)] tabular-nums"
        >
          {month}.{day}
        </time>
        <span className="meta mt-1.5 block">
          {year}
          <span className="meta-sep">{formatWeekday(diary.publishedAt, timeZone)}</span>
        </span>
      </p>

      <div className="min-w-0">
        <h3 className="text-h3 font-serif text-[var(--text-heading)]">
          <Link href={notePath(diary.nid)} className="diary-card__title-link link-quiet">
            {diary.title}
          </Link>
        </h3>
        {diary.hasPassword ? (
          <p className="meta mt-1.5">{t(locale, 'diary.protectedTitle')}</p>
        ) : preview ? (
          <p className="text-small mt-1.5 line-clamp-2 max-w-[var(--measure-note)] text-[var(--text-secondary)]">
            {preview}
          </p>
        ) : null}
        {chips.length > 0 ? <p className="meta mt-2">{chips.join(' · ')}</p> : null}
      </div>
    </article>
  )
}
