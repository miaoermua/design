import type { FeatureManifest } from '../types'

/**
 * 不进内置导航：入口由站点主人在主题配置 `nav.more.subMenu` 里自己加
 * （`{ title: 思考, url: /thinking }`）。
 *
 * `/thinking/[id]` 的地址不能改：core 发的评论通知邮件直接链到这里。
 */
export const thinkingFeature: FeatureManifest = {
  key: 'thinking',
  name: '思考',
  description: '随手记下的短想法：按时间倒序，评论在原地展开。',
  routes: ['/thinking', '/thinking/[id]'],
  endpoints: ['GET /recently', 'GET /recently/:id', 'GET /recently/attitude/:id'],
}
