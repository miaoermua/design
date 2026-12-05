import type { FeatureManifest } from '../types'

export const articlesFeature: FeatureManifest = {
  key: 'articles',
  name: '文章',
  description: '长文列表与阅读页：分类、标签、相关阅读与上下篇。',
  /**
   * `/articles`                      — 列表
   * `/posts/[category]/[slug]`       — 详情（与上游 core / Shiro / Kami 同形）
   * `/articles/[category]/[slug]`    — 旧详情地址的 308 兼容层
   *
   * 兼容层带 `requireFeature` 守卫、也确实属于这个模块，所以一并登记：
   * 漏登记的话关模块时它会被漏掉，还会让 `tests/feature-manifest.test.ts`
   * 的覆盖率检查失败。
   */
  routes: ['/articles', '/posts/[category]/[slug]', '/articles/[category]/[slug]'],
  endpoints: ['GET /posts', 'GET /posts/:category/:slug', 'GET /aggregate'],
}
