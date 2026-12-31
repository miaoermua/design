import Link from 'next/link'
import { iconClass } from '@/components/ui/icons'
import { IndexSection } from '@/components/ui/index-grid'
import { Prose } from '@/components/ui/prose'
import type { Thinking } from '@/lib/api'
import { renderMarkdown } from '@/lib/content/markdown'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { thinkingPath } from '@/lib/routes'
import { formatCompact, formatTime } from '@/lib/utils/date'
import { ThinkingActions } from './thinking-actions'

interface ThinkingItemProps {
  thinking: Thinking
  timeZone: string
  likeEnabled: boolean
  /** 在原地展开评论所需的站点设置；null = 不出评论入口（单条页的评论区在下方） */
  comments: { allowGuest: boolean } | null
}

/**
 * 一条思考：左轨是时间（也是这条的固定链接），右侧是正文、关联内容与操作行。
 *
 * 没有标题，所以不进标题层级；读屏用时间给这一条命名。
 */
export async function ThinkingItem({
  thinking,
  timeZone,
  likeEnabled,
  comments,
}: ThinkingItemProps) {
  const locale = await getLocale()
  const { html } = await renderMarkdown(thinking.content, locale, {
    enrichments: thinking.enrichments,
  })
  const labelId = `thinking-${thinking.id}`

  return (
    <article aria-labelledby={labelId}>
      <IndexSection
        as="div"
        className="max-lg:gap-y-2"
        rail={
          <Link
            id={labelId}
            href={thinkingPath(thinking.id)}
            prefetch={false}
            className="meta thinking__time link-quiet"
          >
            <time dateTime={thinking.createdAt}>
              <span>{formatCompact(thinking.createdAt, timeZone)}</span>{' '}
              <span>{formatTime(thinking.createdAt, timeZone)}</span>
            </time>
          </Link>
        }
      >
        <Prose html={html} className="thinking__body" />

        {thinking.ref ? (
          <p className="text-small mt-3 text-[var(--text-secondary)]">
            <Link href={thinking.ref.href} className="link-quiet inline-flex items-baseline gap-1">
              <i aria-hidden="true" className={iconClass('link', 'size-[0.9em] self-center')} />
              {thinking.ref.title ?? t(locale, 'thinking.refThinking')}
            </Link>
          </p>
        ) : null}

        <ThinkingActions
          id={thinking.id}
          likes={thinking.likes}
          likeEnabled={likeEnabled}
          commentCount={thinking.commentCount}
          comments={comments && thinking.allowComment ? { ...comments, timeZone } : null}
        />
      </IndexSection>
    </article>
  )
}
