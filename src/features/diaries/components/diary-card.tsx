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
 * 日期先于标题：左侧一枚日期戳（`MM.DD` + 星期），右侧标题与摘要。
 * 与首页文章索引（标题在前、日期贴右）刻意不同：文章按主题挑，日记按时间读。
 *
 * 元信息行只保留年份：时刻与周次都曾是这一行的成员，实测对「最近在想什么」
 * 没有阅读价值——几点写的不影响读者判断，周次更只是自我安慰的进度条。
 * 心情与天气同理不输出：情绪属于单篇的细节，留在 `/notes/list` 与详情页。
 *
 * 不渲染完整 Markdown，只取纯文本摘要；受密码保护时不取摘要。
 */
export async function DiaryCard({ diary, timeZone }: DiaryCardProps) {
  const locale = await getLocale()
  const preview = diary.hasPassword ? null : excerpt(diary.content, 120)
  const { year, month, day } = getDateParts(diary.publishedAt, timeZone)

  return (
    <article className="diary-card grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-5 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-x-6">
      <p className="pt-1">
        <time
          dateTime={toDateTimeAttr(diary.publishedAt, timeZone)}
          className="text-h2 block font-sans leading-none text-[var(--text-heading)] tabular-nums"
        >
          {month}.{day}
        </time>
        <span className="meta mt-2 block">{formatWeekday(diary.publishedAt, timeZone)}</span>
      </p>

      <div className="min-w-0">
        <h3 className="text-h3 font-sans text-[var(--text-heading)]">
          <Link href={notePath(diary.nid)} className="diary-card__title-link link-quiet">
            {diary.title}
          </Link>
        </h3>
        {diary.hasPassword ? (
          <p className="meta mt-2">{t(locale, 'diary.protectedTitle')}</p>
        ) : preview ? (
          <p className="text-small mt-2 line-clamp-2 max-w-[var(--measure-note)] text-[var(--text-secondary)]">
            {preview}
          </p>
        ) : null}
        <p className="meta mt-2">{year}</p>
      </div>
    </article>
  )
}
