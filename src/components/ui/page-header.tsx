import type { ReactNode } from 'react'
import { cn } from '@/lib/utils/cn'

interface PageHeaderProps {
  /** 小号引导词，例如「文章」「2026」 */
  kicker?: string | null
  title: string
  /** 叠字水印的英文词（Bilingual Overlay Typography）；不传则不渲染装饰层 */
  en?: string
  description?: string | null
  /** 标题下方的元信息（数量、筛选等） */
  meta?: ReactNode
  children?: ReactNode
  className?: string
}

/** 内页统一的编辑式页头：小引导词 + 衬线大标题 + 摘要 */
export function PageHeader({
  kicker,
  title,
  en,
  description,
  meta,
  children,
  className,
}: PageHeaderProps) {
  return (
    <header className={cn('pt-12 pb-8 sm:pt-16', className)}>
      {kicker ? (
        <p className="meta flex items-center gap-3">
          <span aria-hidden="true" className="h-px w-7 shrink-0 rounded-[var(--radius-full)] bg-[var(--accent-line)]" />
          {kicker}
        </p>
      ) : null}
      <h1
        data-en={en}
        className={cn(
          'text-pageheading mt-4 font-sans text-[var(--text-heading)]',
          en && 'backdrop-title',
          // 无 kicker 时英文上浮露头：kicker 让出的空间正好接住它（有 kicker 会撞）
          en && !kicker && 'backdrop-title--rise',
        )}
      >
        {title}
      </h1>
      {description ? (
        <p className="mt-4 max-w-[var(--measure-copy)] text-pretty text-[var(--text-secondary)]">
          {description}
        </p>
      ) : null}
      {meta ? <div className="mt-6">{meta}</div> : null}
      {children}
    </header>
  )
}

interface SectionHeadingProps {
  title: string
  /** 叠字水印的英文词（装饰层，40–56px 垫在标签后面） */
  en?: string
  /** 右侧动作（「全部 →」之类） */
  action?: ReactNode
  className?: string
}

export function SectionHeading({ title, en, action, className }: SectionHeadingProps) {
  return (
    <div className={cn('flex items-baseline justify-between gap-4', className)}>
      <h2
        data-en={en}
        className={cn('section-label', en && 'backdrop-title backdrop-title--sm')}
      >
        {title}
      </h2>
      {action}
    </div>
  )
}
