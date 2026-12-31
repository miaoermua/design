import type { V2Recently, V2RecentlyAttitude, V2RecentlyList } from '../contracts/v2/recently'
import type { Thinking, ThinkingPage } from '../domain/thinking'
import { unwrapListBody } from '../adapters/common'
import { adaptThinking } from '../adapters/thinking'
import { requestV2 } from '../client/http'
import { NotFoundError } from '../errors'

/**
 * `GET /recently` —— 思考列表，按时间倒序。
 *
 * core 只有 `before` / `after` 游标，不返回总数。多取一条来判断还有没有下一页，
 * 免得最后一页刚好取满时多出一个点进去是空的「更早」。
 */
export async function listThinking(
  options: { before?: string; size?: number } = {},
): Promise<ThinkingPage> {
  const size = Math.min(49, Math.max(1, options.size ?? 10))
  const body = await requestV2<V2RecentlyList>('/recently', {
    query: { before: options.before, size: size + 1 },
    tags: ['thinking'],
  })
  const rows = unwrapListBody<V2Recently>(body, '/recently')
  const items = rows.slice(0, size).map(adaptThinking)
  return { items, nextCursor: rows.length > size ? (items.at(-1)?.id ?? null) : null }
}

/** `GET /recently/:id` —— 不存在时 core 返回 200 + null，这里统一成 NotFoundError */
export async function getThinking(id: string): Promise<Thinking> {
  const body = await requestV2<V2Recently | null>(`/recently/${encodeURIComponent(id)}`, {
    tags: ['thinking'],
  })
  if (!body || typeof body !== 'object' || !body.id) {
    throw new NotFoundError(`思考不存在：${id}`, { path: `/recently/${id}`, body })
  }
  return adaptThinking(body)
}

/**
 * 喜欢一条思考。返回这次有没有让计数 +1。
 *
 * core 的 `/recently/attitude/:id` 是**按 IP 的开关**：同一 IP 第二次提交会取消上一次
 * （code -1）。主题的请求都从服务端发出，core 看到的往往是同一个出口 IP，照直转发就会
 * 变成「第二位读者点喜欢，取消了第一位的」。所以这里只加不减：发现被取消就再提交一次补回。
 *
 * 用 GET：线上 core 12.x 没有这条 POST 路由（实测 404 `Cannot POST`），更新的 core
 * 两种方法都收。
 */
export async function likeThinking(id: string): Promise<boolean> {
  const vote = () =>
    requestV2<V2RecentlyAttitude>(`/recently/attitude/${encodeURIComponent(id)}`, {
      query: { attitude: 0 },
      revalidate: 0,
    })

  if ((await vote()).code !== -1) return true
  await vote()
  return false
}
