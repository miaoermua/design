import Link from 'next/link'
import type { Diary } from '@/lib/api'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { notePath } from '@/lib/routes'
import { formatCompact, toDateTimeAttr } from '@/lib/utils/date'
import { excerpt } from '@/lib/utils/text'

interface DiaryCardProps {
  diary: Diary
  timeZone: string
}

/**
 * 首页日记条目：标题 + 日期 + 两行摘要。
 *
 * 首行与首页文章索引（`ArticleRow minimal`）逐项一致：标题 `text-rowtitle`，
 * 日期 `.meta` 同一种写法，≥sm 贴右缘同基线、<sm 落到标题下方。两个区块因此
 * 共用一条左对齐线和一条日期线；日记只多一段摘要。
 *
 * 标题与摘要同在第一列、同一个 `--measure-copy` 上限，左右边界一致；日期独占
 * 第二列，摘要不会伸到日期下方。
 *
 * 星期、心情与天气不输出：属于单篇的细节，留在 `/notes/list` 与详情页。
 *
 * 不渲染完整 Markdown，只取纯文本摘要；受密码保护时不取摘要。
 */
export async function DiaryCard({ diary, timeZone }: DiaryCardProps) {
  const locale = await getLocale()
  const summary = diary.hasPassword
    ? t(locale, 'diary.protectedTitle')
    : excerpt(diary.content, 120)

  return (
    <article className="diary-card grid gap-y-1 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-baseline sm:gap-x-6">
      <h3 className="text-rowtitle max-w-[var(--measure-copy)] min-w-0 font-sans text-[var(--text-heading)]">
        <Link href={notePath(diary.nid)} className="diary-card__title-link link-quiet">
          {diary.title}
        </Link>
      </h3>
      <p className="meta">
        <time dateTime={toDateTimeAttr(diary.publishedAt, timeZone)}>
          {formatCompact(diary.publishedAt, timeZone)}
        </time>
      </p>
      {summary ? (
        <p className="text-body mt-2 line-clamp-2 max-w-[var(--measure-copy)] min-w-0 text-[var(--text-secondary)] sm:col-start-1">
          {summary}
        </p>
      ) : null}
    </article>
  )
}
