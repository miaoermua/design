'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils/cn'

/**
 * 错误便签的纸色：五档纸色按「出错的路径」做稳定哈希（同一套 /says 便签色）。
 *
 * 为什么不直接在 PageError 里 Math.random()：PageError 是服务端组件，
 * 而 Next 会预渲染 not-found，随机数会被冻结成同一张色；放在客户端读
 * pathname 既不会 hydration 打架，又能让不同坏链拿到不同纸色，
 * 同一条坏链刷新后颜色不变（与 /says 的约定一致）。
 */
const TONES = ['sage', 'blue', 'clay', 'ochre', 'cream'] as const

function hashPath(path: string): number {
  let hash = 0x811c9dc5
  for (let index = 0; index < path.length; index += 1) {
    hash ^= path.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

export function PageErrorNote({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  const pathname = usePathname() ?? '404'
  const tone = TONES[hashPath(pathname) % TONES.length]

  return (
    <section className={cn('page-error__note', `page-error__note--${tone}`, className)}>
      {children}
    </section>
  )
}
