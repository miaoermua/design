import type { FeatureManifest } from '../types'

export const articlesFeature: FeatureManifest = {
  key: 'articles',
  name: '文章',
  description: '长文列表与阅读页：分类、标签、相关阅读与上下篇。',
  /**
   * `/posts`                      — 列表
   * `/posts/[category]/[slug]`    — 详情（与上游 core / Shiro / Kami 同形）
   *
   * 旧 `/articles` 列表与 `/articles/[category]/[slug]` 详情地址的 308 兼容层
   * 曾并存于此，站点上线时间不长、外链存量可忽略，已按站点主人的决定整体移除
   * （旧地址现在 404）。`tests/feature-manifest.test.ts` 校验这里的清单与
   * `src/app` 实际路由一一对应。
   */
  routes: ['/posts', '/posts/[category]/[slug]'],
  endpoints: ['GET /posts', 'GET /posts/:category/:slug', 'GET /aggregate'],
}
