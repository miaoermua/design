'use client'

import { useCallback, useSyncExternalStore } from 'react'
import { useLocale } from '@/lib/i18n/client'
import { t } from '@/lib/i18n/dictionary'
import { notify } from '@/lib/notifications/store'

export type LikeTarget = 'Post' | 'Note' | 'Thinking'
export type LikeState = 'idle' | 'pending' | 'done'

/**
 * 点赞状态的模块级共享 store。
 *
 * 同一个对象会渲染多份入口（文章操作栏的侧栏与页底、思考的列表与单条页）——
 * 状态若留在组件里，在一处点赞后到另一处会看到「未点赞」的旧相，甚至诱发重复请求。
 * 以 `${type}:${id}` 为键集中存放，几份实例同相。
 */
const likeStates = new Map<string, LikeState>()
const likeListeners = new Set<() => void>()

function setLikeState(key: string, next: LikeState): void {
  if (likeStates.get(key) === next) return
  likeStates.set(key, next)
  for (const listener of likeListeners) listener()
}

function subscribe(listener: () => void): () => void {
  likeListeners.add(listener)
  return () => {
    likeListeners.delete(listener)
  }
}

/** 仅测试用：模块级 store 会跨用例存活，测试之间要清场 */
export function resetLikeStates(): void {
  likeStates.clear()
  likeListeners.clear()
}

/** 点赞：状态、请求与通知。`like()` 返回后端是否明确记了 +1 */
export function useLike(id: string, type: LikeTarget) {
  const locale = useLocale()
  const key = `${type}:${id}`
  const state = useSyncExternalStore(
    subscribe,
    () => likeStates.get(key) ?? 'idle',
    () => 'idle' as LikeState,
  )

  const like = useCallback(async (): Promise<boolean> => {
    if ((likeStates.get(key) ?? 'idle') !== 'idle') return false
    setLikeState(key, 'pending')

    try {
      const response = await fetch('/api/interactions/like', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id, type }),
      })
      if (!response.ok) throw new Error(String(response.status))
      const result = (await response.json().catch(() => null)) as { counted?: boolean } | null

      setLikeState(key, 'done')
      notify({
        level: 'success',
        title: t(locale, 'notify.likeSaved'),
        description: t(locale, 'notify.likeSavedHint'),
      })
      return result?.counted === true
    } catch {
      setLikeState(key, 'idle')
      notify({
        level: 'error',
        title: t(locale, 'notify.likeFailed'),
        description: t(locale, 'notify.likeFailedHint'),
      })
      return false
    }
  }, [id, key, locale, type])

  return { state, like }
}
