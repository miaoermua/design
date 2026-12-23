'use client'

import { useState } from 'react'
import { CoverImage } from '@/components/ui/cover-image'
import { iconClass } from '@/components/ui/icons'
import type { CommentItem } from '@/lib/api'
import { useLocale } from '@/lib/i18n/client'
import { t, tf } from '@/lib/i18n/dictionary'
import { formatDate } from '@/lib/utils/date'
import { CommentComposer } from './comment-composer'

interface CommentCardProps {
  comment: CommentItem
  /** 根评论 id：长线程补页按根评论取 */
  rootId: string
  timeZone: string
  allowGuest: boolean
  depth?: number
  /** 被回复者的名字：只在回复上出现，用来区分「回给谁」而不是靠缩进猜 */
  replyTo?: string
  onChanged: () => void
  onLoadThread: (rootId: string) => void
}

/**
 * 单条评论
 *
 * 正文按纯文本渲染（`whitespace-pre-wrap`），不解析 Markdown：
 * Core 的评论字段是文本，把访客输入当 Markdown 渲染会打开一条不必要的注入面。
 *
 * 版面是 Shiro 的聊天气泡：
 *   - 作者 / 时间在气泡之上，头像在流内、与气泡底缘对齐（`.comment__row` 的
 *     `align-items: flex-end`），所以挨着头像的左下角收小圆角，其余三角大圆角；
 *   - 回复入口不再是气泡下方那行文字，而是气泡右下角一颗独立小圆键
 *     （mingcute message-circle-reply），与 Shiro 的 CommentActionButtonGroup 同形。
 * 头像压在气泡底而不是顶部：评论只有一两行时，顶对齐会让头像孤零零悬在
 * 名字那一行旁边，气泡与头像看起来分属两块。
 *
 * 嵌套是「根 + 后代」树，但缩进只做一层（根评论顶格、后代统一左缩进一个头像位）：
 * 按真实层级层层缩进会让中文段落在第三层就窄到每行三四个字。
 * 气泡自己就是边界，所以**不再画左侧竖线**（0.7 起撤掉 `.comment__replies` 的
 * border-left）——气泡 + 缩进已经说明「这是对上面那条的回复」，
 * 再补一条线只是把评论区画成表格。层级关系靠「回复给谁」与缩进表达。
 */
export function CommentCard({
  comment,
  rootId,
  timeZone,
  allowGuest,
  depth = 0,
  replyTo,
  onChanged,
  onLoadThread,
}: CommentCardProps) {
  const locale = useLocale()
  const [replying, setReplying] = useState(false)

  const name = comment.author.url ? (
    <a href={comment.author.url} target="_blank" rel="noreferrer noopener nofollow">
      {comment.author.name}
    </a>
  ) : (
    <>{comment.author.name}</>
  )

  // 头像地址来自访客输入（服务端已校验协议），可能失效；空位用名字首字代替
  const initial = comment.author.name.trim().charAt(0)

  return (
    <li className="comment" data-depth={Math.min(depth, 2)}>
      <article className="comment__row">
        <span className="comment__avatar" aria-hidden="true">
          {comment.author.avatar ? (
            <CoverImage
              src={comment.author.avatar}
              alt=""
              width={32}
              height={32}
              referrerPolicy="no-referrer"
              className="size-full"
              fallback={initial}
            />
          ) : (
            initial
          )}
        </span>

        <div className="comment__main">
          <p className="comment__meta">
            <span className="comment__author">{name}</span>
            <time className="comment__time" dateTime={comment.createdAt}>
              {formatDate(comment.createdAt, timeZone)}
            </time>
            {comment.pinned ? (
              <span className="comment__pin">{t(locale, 'comments.pinned')}</span>
            ) : null}
            {replyTo ? (
              <span className="comment__target">
                {tf(locale, 'comments.replyTo', { name: replyTo })}
              </span>
            ) : null}
          </p>

          <div className="comment__bubble">
            <p className="comment__text">{comment.text}</p>

            {/* 回复入口：气泡右下角一颗独立小圆键，悬停才完全显形（见 reading.css） */}
            {allowGuest ? (
              <button
                type="button"
                onClick={() => setReplying((value) => !value)}
                className="comment__reply"
                aria-expanded={replying}
                aria-label={
                  replying ? t(locale, 'comments.collapse') : t(locale, 'comments.reply')
                }
                title={replying ? t(locale, 'comments.collapse') : t(locale, 'comments.reply')}
              >
                <i
                  aria-hidden="true"
                  className={iconClass(replying ? 'close' : 'reply', 'size-[0.85em]')}
                />
              </button>
            ) : null}
          </div>

          {comment.hiddenCount > 0 && comment.nextCursor ? (
            <div className="comment__actions">
              <button
                type="button"
                onClick={() => onLoadThread(rootId)}
                className="comment__action comment__action--accent"
              >
                {tf(locale, 'comments.hiddenCount', { count: comment.hiddenCount })}
              </button>
            </div>
          ) : null}
        </div>
      </article>

      {/* 回复表单与子回复都挂在行外：头像要贴气泡底，不能跟着整棵子树一起下沉 */}
      {replying ? (
        <CommentComposer
          variant="reply"
          parentId={comment.id}
          replyTo={comment.author.name}
          onCancel={() => setReplying(false)}
          onSuccess={() => {
            setReplying(false)
            onChanged()
          }}
        />
      ) : null}

      {comment.replies.length > 0 ? (
        <ul className="comment__replies">
          {comment.replies.map((reply) => (
            <CommentCard
              key={reply.id}
              comment={reply}
              rootId={rootId}
              timeZone={timeZone}
              allowGuest={allowGuest}
              depth={depth + 1}
              replyTo={comment.author.name}
              onChanged={onChanged}
              onLoadThread={onLoadThread}
            />
          ))}
        </ul>
      ) : null}
    </li>
  )
}
