import type { ReactNode } from 'react'
import { Container } from '@/components/ui/container'
import { PageErrorNote } from '@/components/ui/page-error-note'

interface PageErrorProps {
  /** 元信息行（meta 风格）：`404 · NOT FOUND` / 应用错误 */
  kicker: ReactNode
  title: ReactNode
  description?: ReactNode
  /** 诊断信息（describeError、digest）：mono、弱化，不抢标题 */
  details?: ReactNode
  actions?: ReactNode
  className?: string
}

/**
 * 整页错误骨架（404 / error.tsx 共用）。
 *
 * 只负责视觉结构：一张居中的便签纸（纸色与 /says 同源，略歪），
 * 内容跟着纸一起旋转；不做 i18n、不碰日志、不决定操作。
 */
export function PageError({
  kicker,
  title,
  description,
  details,
  actions,
  className,
}: PageErrorProps) {
  return (
    <Container>
      <div className="page-error">
        <PageErrorNote className={className}>
          <p className="meta">{kicker}</p>
          <h1 className="text-title mt-3 font-sans text-[var(--text-heading)]">{title}</h1>
          {description ? (
            <div className="text-small mt-3 max-w-[var(--measure-copy)] text-[var(--text-primary)]">
              {description}
            </div>
          ) : null}
          {details}
          {actions ? <div className="page-error__actions">{actions}</div> : null}
        </PageErrorNote>
      </div>
    </Container>
  )
}
