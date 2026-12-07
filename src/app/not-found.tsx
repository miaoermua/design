import Link from 'next/link'
import { Container } from '@/components/ui/container'
import { SearchTrigger } from '@/components/layout/search-trigger'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

/**
 * 404
 *
 * 这里也走 i18n：404 是读者最常撞见的一页，留中文会显得整个英文站点
 * 只有这一块没翻译。`not-found.tsx` 仍处在请求上下文里，可以读 locale。
 *
 * 搜索入口用 `SearchTrigger`（按钮）而不是链接：搜索已全部收敛到面板，
 * 独立的 `/search` 页面已删除，画成链接只会是死链。
 */
export default async function NotFound() {
  const locale = await getLocale()

  return (
    <Container>
      <div className="py-24 sm:py-32">
        <p className="meta">404</p>
        <h1 className="text-title mt-3 font-sans text-[var(--text-heading)]">
          {t(locale, 'notFound.title')}
        </h1>
        <p className="text-small mt-3 max-w-[var(--measure-copy)] text-[var(--text-secondary)]">
          {t(locale, 'notFound.description')}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link href="/" className="link-quiet text-small">
            {t(locale, 'notFound.backHome')}
          </Link>
          {/* 归档已并入探索：直接给终点地址，少一次 308 跳转 */}
          <Link href="/explore" className="link-quiet text-small">
            {t(locale, 'notFound.browseArchives')}
          </Link>
          <div className="w-full max-w-[14rem]">
            <SearchTrigger label={t(locale, 'notFound.search')} />
          </div>
        </div>
      </div>
    </Container>
  )
}
