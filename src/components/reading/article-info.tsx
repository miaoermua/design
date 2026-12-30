import type { Locale } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'
import { formatDate, formatTime } from '@/lib/utils/date'

interface ArticleInfoProps {
  title: string
  /** 作者名；站点没有配置 owner 时不渲染这一行，而不是写「佚名」 */
  author: string | null
  /** 规范化后的绝对地址；为 null 时不渲染链接行 */
  url: string | null
  publishedAt: string
  modifiedAt: string | null
  timeZone: string
  locale: Locale
}

/**
 * 文章信息
 *
 * 位置：正文结束处、版权条款之前。它是**收束性的元数据**，
 * 让读者在离开页面前能一眼拿到「这篇是谁写的、原文在哪、什么时候改的」。
 *
 * 排版与 Kami / Shiro 的 PostCopyright 同构：单列「字段：值」，不画表格、
 * 不挂顶线、不出可见小标题——它是页脚注记，不是数据表。与正文之间的距离
 * 交给父级的留白（文章页 `.article-end`），与版权条款之间的那条线由
 * `.article-copyright` 自己画，这里自身不带外边距。
 * 小标题保留给读屏（`sr-only`），区块仍然可以被标题导航跳到。
 *
 * 时间只留一行：页头已经给出创建日期，这里给「最后修改时间」；
 * 按展示精度（分钟）没改过时才退回「发布时间」，同一串数字不出现两次。
 */
export function ArticleInfo({
  title,
  author,
  url,
  publishedAt,
  modifiedAt,
  timeZone,
  locale,
}: ArticleInfoProps) {
  const precise = (iso: string) => `${formatDate(iso, timeZone)} ${formatTime(iso, timeZone)}`

  const publishedText = precise(publishedAt)
  const modifiedText = modifiedAt ? precise(modifiedAt) : null
  const time =
    modifiedAt && modifiedText && modifiedText !== publishedText
      ? { label: t(locale, 'article.info.modified'), iso: modifiedAt, text: modifiedText }
      : { label: t(locale, 'article.info.published'), iso: publishedAt, text: publishedText }

  return (
    <section className="article-info" aria-labelledby="article-info-heading">
      <h2 id="article-info-heading" className="sr-only">
        {t(locale, 'article.info.label')}
      </h2>

      <dl className="article-info__rows">
        <div className="article-info__row">
          <dt>{t(locale, 'article.info.title')}</dt>
          <dd>{title}</dd>
        </div>

        {author ? (
          <div className="article-info__row">
            <dt>{t(locale, 'article.info.author')}</dt>
            <dd>{author}</dd>
          </div>
        ) : null}

        {url ? (
          <div className="article-info__row">
            <dt>{t(locale, 'article.info.url')}</dt>
            <dd>
              <a href={url} className="article-info__link">
                {url}
              </a>
            </dd>
          </div>
        ) : null}

        <div className="article-info__row">
          <dt>{time.label}</dt>
          <dd>
            <time dateTime={time.iso}>{time.text}</time>
          </dd>
        </div>
      </dl>
    </section>
  )
}
