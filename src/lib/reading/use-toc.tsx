'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import type { TocItem } from '@/lib/content/markdown'
import { tocStore } from './toc-store'

export function useTocItems(): TocItem[] {
  return useSyncExternalStore(tocStore.subscribe, tocStore.getSnapshot, tocStore.getServerSnapshot)
}

/**
 * 挂载时把当前阅读页的目录同步到全局 store，卸载时只清掉自己那一份。
 *
 * 令牌在挂载时生成一次（useState 惰性初始化，重渲染不换）：页面 A 卸载晚于
 * 页面 B 挂载时，A 的清理会因为令牌不匹配而跳过，不会抹掉 B 已经写进去的目录。
 * 不用「渲染期读写 ref」的写法：React Compiler 视其为渲染副作用（react-hooks/refs）。
 */
export function TocSync({ items }: { items: TocItem[] }) {
  const [token] = useState(() => Symbol('toc'))

  useEffect(() => {
    tocStore.setItems(items, token)
  }, [items, token])

  useEffect(() => () => tocStore.clear(token), [token])

  return null
}
