/**
 * 连接事件 → 通知队列的桥（框架无关）
 *
 * Status Capsule 继续负责**持续**状态展示；这里只把「进入故障」与「故障结束」
 * 两个**边沿**翻译成通知，交给 notificationStore（Sonner 只负责渲染）：
 *
 * - 一次断开只通知一次：重连期间快照会随重试次数（attempt）反复更新，
 *   但 `kind` 保持不变 —— 桥只认 kind 的边沿，不做计数；
 * - 浏览器离线与 Socket.IO 断开去重：两者在 statusStore 里都落到
 *   `offline` / `realtime` 两个 kind 上，故障相位内 kind 互换（例如网络恢复后
 *   Socket 仍在重连）不再重复提醒，恢复时统一补一条成功；
 * - 初始化与普通状态同步不触发：挂载时按当前快照定初始相位，不回放历史；
 *   `connecting` / `online` / `idle` 以及 api 失败（内容层，胶囊已承担）
 *   都不进入故障相位。
 *
 * 通知语义复用 notificationStore（dedupeKey 兜底 + 统一队列渲染），
 * 不另起 Toast 通道。文案由调用方按 locale 从字典取 —— 与状态胶囊共用
 * 同一批键，同一状态两种呈现不说两套话。
 */

import type { StatusSnapshot } from '@/lib/status/store'
import type { NotificationInput } from './store'

export interface ConnectionNoticeCopy {
  offline: NotificationInput
  realtime: NotificationInput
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
export function createConnectionNoticeBridge(
  options: ConnectionNoticeBridgeOptions,
): () => void {
  const { subscribe, getSnapshot, notify, copy } = options

  // 初始相位按当前快照判定：挂载时已经断开就只记相位，不补发通知
  let down = DOWN_KINDS.has(getSnapshot().kind ?? '')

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

    // recovered / null / api 都意味着实时链路已回到可用状态
    // （api 是内容层失败，胶囊已承担，实时连接本身不再处于断开相位）
    if (!down) return
    down = false
    notify({ ...copy.recovered, dedupeKey: 'connection.recovered' })
  })
}
