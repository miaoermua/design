'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { Locale } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'

/**
 * 整页错误的三枚操作：回到首页 / 返回 / 刷新。
 *
 * 图标走全站同一套 mingcute class（构建期打进 CSS）。
 * `onRefresh` 给 error.tsx 用：错误边界里「刷新」优先调 reset() 重新渲染，
 * 不行再整页重载；404 没有边界可 reset，直接 reload。
 */
export function PageErrorActions({
  locale,
  onRefresh,
}: {
  locale: Locale
  onRefresh?: () => void
}) {
  const router = useRouter()

  const refresh = () => {
    if (onRefresh) onRefresh()
    else window.location.reload()
  }

  return (
    <>
      <Link href="/" className="page-error__action">
        <i aria-hidden="true" className="i-mingcute-home-2-line size-4" />
        {t(locale, 'action.backHome')}
      </Link>
      <button type="button" className="page-error__action" onClick={() => router.back()}>
        <i aria-hidden="true" className="i-mingcute-arrow-left-line size-4" />
        {t(locale, 'action.back')}
      </button>
      <button type="button" className="page-error__action" onClick={refresh}>
        <i aria-hidden="true" className="i-mingcute-refresh-4-line size-4" />
        {t(locale, 'action.refresh')}
      </button>
    </>
  )
}
