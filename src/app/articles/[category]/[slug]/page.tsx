import { permanentRedirect } from 'next/navigation'
import { requireFeature } from '@/core/registry/guard'

/**
 * 旧详情路由的兼容层：`/articles/:category/:slug` → `/posts/:category/:slug`。
 *
 * 文章详情迁到 `/posts` 之后，历史上分享出去、躺在搜索引擎索引里的
 * `/articles/<分类>/<slug>` 会 404。这里保留一跳 308：两个地址的**路径形状
 * 完全相同**（同一对 category / slug），所以不需要取数就能算出目标——
 * 这与日记的兼容层不同（那里要从雪花 id 换算 nid，必须先取数）。
 *
 * **用 308（`permanentRedirect`）而不是 307**：路由迁移是永久性的，同一个旧地址
 * 永远对应同一个新地址（分类 slug 与文章 slug 都不会变）。307 会让搜索引擎
 * 保留旧 URL、不传递权重；308 则等价于 301 且保留请求方法，是这类迁移的正确语义。
 *
 * 守卫仍然要在最前面：模块关掉时零请求直接 404，而不是先重定向再 404。
 */
interface LegacyArticlePageProps {
  params: Promise<{ category: string; slug: string }>
}

export default async function LegacyArticlePage({ params }: LegacyArticlePageProps) {
  requireFeature('articles')

  const { category, slug } = await params

  // 参数原样透传：两个地址的动态段语义一致，不需要在这里解码再编码。
  permanentRedirect(`/posts/${category}/${slug}`)
}
