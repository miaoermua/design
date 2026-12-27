'use client'

import { useEffect } from 'react'
import { PageError } from '@/components/ui/page-error'
import { PageErrorActions } from '@/components/ui/page-error-actions'
// 客户端错误边界只依赖纯错误工具，避免把服务端数据层打进客户端包
import { describeError } from '@/lib/api/errors'
import { useLocale } from '@/lib/i18n/client'
import { t } from '@/lib/i18n/dictionary'

/**
 * 错误边界
 *
 * 展示真实的错误信息：主题不做「出了点问题」这类掩盖，
 * 部署者需要看到是环境变量、网络还是后端返回了错误。
 * 视觉骨架与 404 共用 PageError；操作与 404 同为 回到首页 / 返回 / 刷新，
 * 这里的「刷新」先调 reset() 重渲染，失败再整页重载。
 */
export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const locale = useLocale()

  useEffect(() => {
    console.error('[folio] render failed:', error)
  }, [error])

  return (
    <PageError
      kicker={t(locale, 'error.kicker')}
      title={t(locale, 'error.title')}
      description={t(locale, 'error.description')}
      details={
        <>
          <p className="text-caption mt-4 max-w-[var(--measure-copy)] font-mono break-words text-[var(--text-primary)]">
            {describeError(error)}
          </p>
          {error.digest ? <p className="meta mt-2">digest: {error.digest}</p> : null}
        </>
      }
      actions={<PageErrorActions locale={locale} onRefresh={reset} />}
    />
  )
}
