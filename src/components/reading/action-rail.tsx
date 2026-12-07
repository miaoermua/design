'use client'

import { useSyncExternalStore } from 'react'
import type { SubscribeOptions } from '@/features/interactions'
import { useLocale } from '@/lib/i18n/client'
import { t } from '@/lib/i18n/dictionary'
import { notify } from '@/lib/notifications/store'
import { cn } from '@/lib/utils/cn'
import { MingCuteIcon } from '@/components/ui/mingcute-icon'
import { SubscribePanel } from './subscribe-panel'

export interface ActionRailProps {
  /** 文章 / 日记 id：点赞需要 */
  id: string
  type: 'Post' | 'Note'
  /** canonical 地址；缺失时分享当前页面地址 */
  shareUrl: string | null
  /** 点赞入口开关：来自 Feature Registry 的 `interactions` */
  like: boolean
  /** 订阅能力与频道：两者都没有时入口不渲染 */
  subscribe: SubscribeOptions
  className?: string
  /** 排列方向：horizontal（默认，文末横排）｜ vertical（悬浮辅助栏竖排） */
  orientation?: 'horizontal' | 'vertical'
  /**
   * 透传给每个操作按钮的类名。移动端文末把 Like/Share/Subscribe 与赞赏
   * 排成等宽一行时，用它给按钮加 `flex-1 justify-center`。
   */
  buttonClassName?: string
}

type LikeState = 'idle' | 'pending' | 'done'

/**
 * 点赞状态的模块级共享 store。
 *
 * 同一组操作会渲染两份（阅读中竖排在侧栏、读到底横排在页底浮层）——
 * 状态若留在组件里，在底部点赞后滚回上方会看到「未点赞」的旧相，
 * 甚至诱发重复请求。以 `${type}:${id}` 为键集中存放，两份实例同相。
 */
const likeStates = new Map<string, LikeState>()
const likeListeners = new Set<() => void>()

function setSharedLikeState(key: string, next: LikeState): void {
  if (likeStates.get(key) === next) return
  likeStates.set(key, next)
  for (const listener of likeListeners) listener()
}

function useSharedLikeState(key: string): LikeState {
  return useSyncExternalStore(
    (listener) => {
      likeListeners.add(listener)
      return () => {
        likeListeners.delete(listener)
      }
    },
    () => likeStates.get(key) ?? 'idle',
    () => 'idle' as LikeState,
  )
}

/** 仅测试用：模块级 store 会跨用例存活，测试之间要清场 */
export function resetLikeStates(): void {
  likeStates.clear()
  likeListeners.clear()
}

/**
 * 详情页操作栏（Blog / Note 共用）
 *
 * 只包含 Like / Share / Subscribe —— 赞赏由阅读辅助栏独立承载；站点是只读的，
 * 没有评论，也没有「收藏到某处」这种后端不存在的能力，因此不做占位按钮。
 *
 * 布局：移动端随正文后横排；桌面端位于右侧阅读辅助栏目录下方。
 * 两处是同一个组件、同一份状态，不做两套实现。
 */
export function ActionRail({
  id,
  type,
  shareUrl,
  like: likeEnabled,
  subscribe,
  className,
  orientation = 'horizontal',
  buttonClassName,
}: ActionRailProps) {
  const locale = useLocale()
  const likeKey = `${type}:${id}`
  const like = useSharedLikeState(likeKey)

  const handleLike = async () => {
    if (like !== 'idle') return
    setSharedLikeState(likeKey, 'pending')

    try {
      const response = await fetch('/api/interactions/like', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id, type }),
      })
      if (!response.ok) throw new Error(String(response.status))

      setSharedLikeState(likeKey, 'done')
      notify({
        level: 'success',
        title: t(locale, 'notify.likeSaved'),
        description: t(locale, 'notify.likeSavedHint'),
      })
    } catch {
      setSharedLikeState(likeKey, 'idle')
      notify({
        level: 'error',
        title: t(locale, 'notify.likeFailed'),
        description: t(locale, 'notify.likeFailedHint'),
      })
    }
  }

  const handleShare = async () => {
    const url = shareUrl ?? window.location.href

    // 系统分享优先：移动端能直接分享到已安装的应用，而不是先进剪贴板
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ url })
        return
      } catch (error) {
        // 用户主动取消不是失败，保持安静
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }

    try {
      await navigator.clipboard.writeText(url)
      notify({ level: 'success', title: t(locale, 'notify.linkCopied') })
    } catch {
      notify({
        level: 'error',
        title: t(locale, 'notify.copyFailed'),
        description: t(locale, 'notify.copyFailedHint'),
      })
    }
  }

  const liked = like === 'done'

  return (
    <div
      className={cn(
        'flex items-center gap-1',
        orientation === 'vertical' ? 'flex-col items-start' : 'flex-row justify-between',
        className,
      )}
      aria-label={t(locale, 'article.actions')}
      role="group"
    >
      {likeEnabled ? (
        <button
          type="button"
          onClick={handleLike}
          disabled={like === 'pending'}
          aria-pressed={liked}
          className={cn('action-rail-button', buttonClassName)}
        >
          <HeartIcon filled={liked} />
          <span>{liked ? t(locale, 'article.liked') : t(locale, 'article.like')}</span>
        </button>
      ) : null}

      <button type="button" onClick={handleShare} className={cn('action-rail-button', buttonClassName)}>
        <ShareIcon />
        <span>{t(locale, 'article.share')}</span>
      </button>

      {subscribe.enabled || subscribe.channels.length > 0 ? (
        <SubscribePanel
          types={subscribe.types}
          channels={subscribe.channels}
          buttonClassName={buttonClassName}
        />
      ) : null}
    </div>
  )
}

function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <MingCuteIcon
      name={filled ? 'mingcute:heart-fill' : 'mingcute:heart-line'}
      className="size-[1.05rem]"
    />
  )
}

function ShareIcon() {
  return <MingCuteIcon name="mingcute:share-2-line" className="size-[1.05rem]" />
}
