import { PageError } from '@/components/ui/page-error'
import { PageErrorActions } from '@/components/ui/page-error-actions'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'

/**
 * 404
 *
 * 这里也走 i18n：404 是读者最常撞见的一页，留中文会显得整个英文站点
 * 只有这一块没翻译。`not-found.tsx` 仍处在请求上下文里，可以读 locale。
 *
 * 视觉是居中一张便签纸（与 /says 同源，见 page-error.css）；
 * 操作区固定三枚：回到首页 / 返回 / 刷新。
 */
export default async function NotFound() {
  const locale = await getLocale()

  return (
    <PageError
      kicker={t(locale, 'notFound.kicker')}
      title={t(locale, 'notFound.title')}
      description={t(locale, 'notFound.description')}
      actions={<PageErrorActions locale={locale} />}
    />
  )
}
