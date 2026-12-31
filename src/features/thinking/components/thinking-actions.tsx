'use client'

import Link from 'next/link'
import { useId, useState, type MouseEvent } from 'react'
import { ExpandSlot, useExpandSlot } from '@/components/ui/expand-slot'
import { iconClass } from '@/components/ui/icons'
import { CommentsThread } from '@/features/comments/components/comments-thread'
import { useLike } from '@/features/interactions/use-like'
import type { CommentPage } from '@/lib/api/domain/comment'
import { useLocale } from '@/lib/i18n/client'
import { t, tf } from '@/lib/i18n/dictionary'
import { notify } from '@/lib/notifications/store'
import { thinkingPath } from '@/lib/routes'

interface ThinkingActionsProps {
  id: string
  likes: number
  likeEnabled: boolean
  commentCount: number
  comments: { allowGuest: boolean; timeZone: string } | null
}

/**
 * 操作行 + 原地展开的评论区。
 *
 * 评论入口是一条指向单条页的真链接：脚本不可用、或用新标签页打开时照常能到评论；
 * 有脚本时拦下点击，在这条思考底下展开。评论到手之后才展开——先展开再等数据，
 * 高度会先撑一截再跳一次。
 */
export function ThinkingActions({
  id,
  likes,
  likeEnabled,
  commentCount,
  comments,
}: ThinkingActionsProps) {
  const locale = useLocale()
  const slotId = useId()
  const slot = useExpandSlot()
  const [loading, setLoading] = useState(false)
  const [thread, setThread] = useState<{ page: CommentPage; revision: number } | null>(null)
  const { state: likeState, like } = useLike(id, 'Thinking')
  // 只有后端明确说「加上了」才显示 +1；同 IP 的重复点赞不会改变计数
  const [likesAfter, setLikesAfter] = useState(0)

  async function toggleComments(event: MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (slot.expanded) {
      slot.close()
      return
    }
    if (loading) return

    setLoading(true)
    const page = await fetchComments(id)
    setLoading(false)
    if (!page) {
      notify({ level: 'error', title: t(locale, 'comments.loadFailed') })
      return
    }
    setThread((previous) => ({ page, revision: (previous?.revision ?? 0) + 1 }))
    slot.open()
  }

  async function handleLike() {
    if (await like()) setLikesAfter(likes + 1)
  }

  if (!comments && !likeEnabled) return null

  const liked = likeState === 'done'
  const likeCount = Math.max(likes, likesAfter)

  return (
    <>
      <div className="thinking__actions">
        {comments ? (
          <Link
            href={thinkingPath(id)}
            prefetch={false}
            onClick={toggleComments}
            aria-expanded={slot.expanded}
            aria-controls={slot.mounted ? slotId : undefined}
            aria-busy={loading || undefined}
            aria-label={
              slot.expanded
                ? t(locale, 'thinking.collapseComments')
                : tf(locale, 'thinking.commentCount', { count: commentCount })
            }
            className="thinking__action"
          >
            <i
              aria-hidden="true"
              className={
                loading
                  ? iconClass('loading', 'size-4 animate-spin')
                  : iconClass('comment', 'size-4')
              }
            />
            {slot.expanded
              ? t(locale, 'comments.collapse')
              : commentCount > 0
                ? commentCount
                : t(locale, 'comments.title')}
          </Link>
        ) : null}

        {likeEnabled ? (
          <button
            type="button"
            onClick={() => void handleLike()}
            disabled={likeState === 'pending'}
            aria-pressed={liked}
            aria-label={tf(locale, 'thinking.likeCount', { count: likeCount })}
            className="thinking__action"
          >
            <i aria-hidden="true" className={iconClass(liked ? 'liked' : 'like', 'size-4')} />
            {likeCount > 0 ? likeCount : t(locale, liked ? 'article.liked' : 'article.like')}
          </button>
        ) : null}
      </div>

      {comments && thread ? (
        <ExpandSlot slot={slot} id={slotId}>
          <CommentsThread
            key={thread.revision}
            refId={id}
            timeZone={comments.timeZone}
            allowGuest={comments.allowGuest}
            initial={thread.page}
            embedded
          />
        </ExpandSlot>
      ) : null}
    </>
  )
}

async function fetchComments(refId: string): Promise<CommentPage | null> {
  try {
    const params = new URLSearchParams({ refId, page: '1', size: '20' })
    const response = await fetch(`/api/comments?${params.toString()}`)
    return response.ok ? ((await response.json()) as CommentPage) : null
  } catch {
    return null
  }
}
