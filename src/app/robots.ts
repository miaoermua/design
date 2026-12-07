import type { MetadataRoute } from 'next'

/** sitemap 地址只在配置了站点地址时给出 */
export default function robots(): MetadataRoute.Robots {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim()
  let sitemap: string | undefined
  if (raw) {
    try {
      sitemap = new URL('/sitemap.xml', raw).toString()
    } catch {
      sitemap = undefined
    }
  }

  /*
   * 不再 disallow `/search`：独立的搜索页面已删除，搜索全部收敛到面板
   * （客户端弹窗，没有可索引的 URL）。留一条指向不存在路径的规则只会误导
   * 爬虫配置审计。
   */
  return {
    rules: [{ userAgent: '*', allow: '/' }],
    ...(sitemap ? { sitemap } : {}),
  }
}
