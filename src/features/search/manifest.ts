import type { FeatureManifest } from '../types'

export const searchFeature: FeatureManifest = {
  key: 'search',
  name: '搜索',
  description: '服务端全文搜索，全部收敛到面板；片段高亮只保留后端插入的 <mark>。',
  /**
   * **没有路由**：搜索已全部收敛到客户端面板（⌘K / Ctrl+K 与各页入口），
   * 独立的 `/search` 页面已删除。面板的数据源是 `/api/search`（BFF），
   * 它不在 `src/app` 的页面路由里，因此 `routes` 为空。
   */
  routes: [],
  endpoints: ['GET /search'],
}
