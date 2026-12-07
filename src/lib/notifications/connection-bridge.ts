/**
 * 连接事件 → 通知队列的桥（框架无关）
 *
 * 这里是连接状态的**唯一**通知通路：Status Capsule 已删除，Sonner 是连接
 * 状态唯一的视觉出口。桥把「进入故障」与「故障结束」两个**边沿**翻译成
 * 通知，交给 notificationStore（Sonner 只负责渲染）：
 *
 * - 一次断开只通知一次：重连期间快照会随重试次数（attempt）反复更新，
 *   但 `kind` 保持不变 —— 桥只认 kind 的边沿，不做计数；
 * - 浏览器离线与 Socket.IO 断开去重：两者在 statusStore 里都落到
 *   `offline` / `realtime` 两个 kind 上，故障相位内 kind 互换（例如网络恢复后
 *   Socket 仍在重连）不再重复提醒，恢复时统一补一条成功；
 * - 初始化与普通状态同步不触发：挂载时按当前快照定初始相位，不回放历史；
 *   `connecting` / `online` / `idle` 不进入故障相位。api 失败是内容层事件，
 *   与连接断开互不干扰：它单独发一条 warning，恢复时不弹「连接已恢复」
 *   （那属于连接事件）；故障相位内 kind 落到 api 同样保持安静。
 *
 * 通知语义复用 notificationStore（dedupeKey 兜底 + 统一队列渲染），
 * 不另起 Toast 通道。文案由调用方按 locale 从字典取，与 statusStore
 * 的 kind 一一对应。
 */

import type { StatusSnapshot } from '@/lib/status/store'
import type { NotificationInput } from './store'

export interface ConnectionNoticeCopy {
  offline: NotificationInput
  realtime: NotificationInput
  api: NotificationInput
  recovered: NotificationInput
}

export interface ConnectionNoticeBridgeOptions {
  /** statusStore 的订阅对（可注入测试替身） */
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => StatusSnapshot
  /** 通常是 notificationStore.notify；注入以便测试 */
  notify: (input: NotificationInput) => unknown
  copy: ConnectionNoticeCopy
}

const DOWN_KINDS: ReadonlySet<string> = new Set(['offline', 'realtime'])

/** 返回退订函数；组件卸载时调用，避免 StrictMode 双挂载重复桥接 */
export function createConnectionNoticeBridge(options: ConnectionNoticeBridgeOptions): () => void {
  const { subscribe, getSnapshot, notify, copy } = options

  // 初始相位按当前快照判定：挂载时已经断开就只记相位，不补发通知
  let down = DOWN_KINDS.has(getSnapshot().kind ?? '')
  // api 失败是独立的单次事件：进入时发一条，之后保持安静直到恢复
  let apiNotified = false

  return subscribe(() => {
    const kind = getSnapshot().kind

    if (kind !== null && DOWN_KINDS.has(kind)) {
      // 故障相位内：attempt 递增、offline ↔ realtime 互换都保持安静
      if (down) return
      down = true
      if (kind === 'offline') notify({ ...copy.offline, dedupeKey: 'connection.offline' })
      else notify({ ...copy.realtime, dedupeKey: 'connection.realtime' })
      return
    }

    if (kind === 'api') {
      // 内容层失败：与连接断开各报一次，互不吞并
      if (apiNotified) return
      apiNotified = true
      notify({ ...copy.api, dedupeKey: 'content.api' })
      return
    }

    // api 恢复：内容层静默归位，不发「连接已恢复」（那属于连接事件）
    apiNotified = false

    // recovered / null / api 都意味着实时链路已回到可用状态
    // （api 是内容层失败，不属于连接事件，实时连接本身不再处于断开相位）
    if (!down) return
    down = false
    notify({ ...copy.recovered, dedupeKey: 'connection.recovered' })
  })
}
