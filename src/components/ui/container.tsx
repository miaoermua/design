import type { ReactNode } from 'react'
import { cn } from '@/lib/utils/cn'

interface ContainerProps {
  children: ReactNode
  className?: string
  /**
   * wide：列表与导航；list：与 /posts 文章列同宽（不含辅助区）的居中单列；
   * prose：正文；narrow：日记；note-nav：日记详情的三列导航版心
   */
  width?: 'wide' | 'list' | 'prose' | 'narrow' | 'note-nav'
}

const widthClass = {
  wide: 'max-w-[var(--container-wide)]',
  /* ≥lg 才收窄：/posts 的辅助侧栏只在 ≥lg 出现，窄屏两边的列宽保持一致 */
  list: 'lg:max-w-[var(--container-list)]',
  prose: 'max-w-[calc(var(--measure-copy)+4rem)]',
  narrow: 'max-w-[var(--container-narrow)]',
  'note-nav': 'max-w-[calc(var(--shell-note-nav)_+_var(--spacing-gutter)_+_var(--spacing-gutter))]',
} as const

export function Container({ children, className, width = 'wide' }: ContainerProps) {
  return (
    <div
      className={cn(
        'mx-auto w-full px-[var(--spacing-gutter)]',
        widthClass[width],
        className,
      )}
    >
      {children}
    </div>
  )
}
