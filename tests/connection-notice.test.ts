import { describe, expect, it } from 'vitest'
import { createConnectionNoticeBridge } from '@/lib/notifications/connection-bridge'
import type { StatusSnapshot } from '@/lib/status/store'
import type { NotificationInput } from '@/lib/notifications/store'

/** statusStore 的测试替身：手动推快照，记录 notify 的每一次调用 */
function harness(initial: StatusSnapshot = { kind: null }) {
  const listeners = new Set<() => void>()
  let snapshot = initial
  const sent: NotificationInput[] = []

  const stop = createConnectionNoticeBridge({
    subscribe: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => snapshot,
    notify: (input) => {
      sent.push(input)
    },
    copy: {
      offline: { level: 'error', title: 'offline-copy' },
      realtime: { level: 'warning', title: 'realtime-copy' },
      api: { level: 'warning', title: 'api-copy' },
      recovered: { level: 'success', title: 'recovered-copy' },
    },
  })

  return {
    sent,
    stop,
    set(next: StatusSnapshot) {
      snapshot = next
      for (const listener of [...listeners]) listener()
    },
  }
}

describe('connection notice bridge', () => {
  it('挂载时已处于断开状态：只记相位，不回放通知', () => {
    const { sent } = harness({ kind: 'realtime', attempt: 3 })
    expect(sent).toEqual([])
  })

  it('初始化与普通同步（connecting / online / idle）都不触发通知', () => {
    const { sent, set } = harness()
    set({ kind: null })
    set({ kind: null })
    expect(sent).toEqual([])
  })

  it('进入断开只通知一次；重连期间 attempt 递增不重复弹出', () => {
    const { sent, set } = harness()
    set({ kind: 'realtime', attempt: 1 })
    set({ kind: 'realtime', attempt: 2 })
    set({ kind: 'realtime', attempt: 5 })
    expect(sent).toEqual([
      { level: 'warning', title: 'realtime-copy', dedupeKey: 'connection.realtime' },
    ])
  })

  it('浏览器离线通知一次；网络恢复但 Socket 仍在重连（offline → realtime）不重复提醒', () => {
    const { sent, set } = harness()
    set({ kind: 'offline' })
    set({ kind: 'offline' })
    set({ kind: 'realtime', attempt: 1 })
    expect(sent).toEqual([
      { level: 'error', title: 'offline-copy', dedupeKey: 'connection.offline' },
    ])
  })

  it('Socket 断开（宽限后）通知一次 warning', () => {
    const { sent, set } = harness()
    set({ kind: 'realtime', attempt: 2 })
    expect(sent).toEqual([
      { level: 'warning', title: 'realtime-copy', dedupeKey: 'connection.realtime' },
    ])
  })

  it('恢复后只通知一次成功：recovered 阶段与随后的归位都不再发', () => {
    const { sent, set } = harness({ kind: 'offline' })
    // 挂载时已断开（相位为 down），恢复仍要通知一次
    set({ kind: 'recovered' })
    set({ kind: null })
    expect(sent).toEqual([
      { level: 'success', title: 'recovered-copy', dedupeKey: 'connection.recovered' },
    ])
  })

  it('断开直接恢复（不经过 recovered）也通知一次成功', () => {
    const { sent, set } = harness()
    set({ kind: 'realtime', attempt: 2 })
    set({ kind: null })
    expect(sent).toEqual([
      { level: 'warning', title: 'realtime-copy', dedupeKey: 'connection.realtime' },
      { level: 'success', title: 'recovered-copy', dedupeKey: 'connection.recovered' },
    ])
  })

  it('api 失败发一条内容层 warning；恢复静默归位，不弹「连接已恢复」', () => {
    const { sent, set } = harness()
    set({ kind: 'api' })
    set({ kind: 'api' })
    expect(sent).toEqual([{ level: 'warning', title: 'api-copy', dedupeKey: 'content.api' }])

    // api 恢复：不发连接恢复通知（那是连接事件的语义）
    set({ kind: null })
    expect(sent).toHaveLength(1)
  })

  it('api 失败与连接断开并存时互不吞并：各发一条，恢复时只补一条连接恢复', () => {
    const { sent, set } = harness()
    set({ kind: 'offline' })
    set({ kind: 'api' })
    set({ kind: 'recovered' })
    expect(sent).toEqual([
      { level: 'error', title: 'offline-copy', dedupeKey: 'connection.offline' },
      { level: 'warning', title: 'api-copy', dedupeKey: 'content.api' },
      { level: 'success', title: 'recovered-copy', dedupeKey: 'connection.recovered' },
    ])
  })

  it('第二个故障周期重新通知：恢复后再次断开会各发一条', () => {
    const { sent, set } = harness()
    set({ kind: 'offline' })
    set({ kind: 'recovered' })
    set({ kind: 'realtime', attempt: 2 })
    set({ kind: null })
    expect(sent).toEqual([
      { level: 'error', title: 'offline-copy', dedupeKey: 'connection.offline' },
      { level: 'success', title: 'recovered-copy', dedupeKey: 'connection.recovered' },
      { level: 'warning', title: 'realtime-copy', dedupeKey: 'connection.realtime' },
      { level: 'success', title: 'recovered-copy', dedupeKey: 'connection.recovered' },
    ])
  })

  it('退订后快照变化不再产生通知', () => {
    const { sent, set, stop } = harness()
    stop()
    set({ kind: 'offline' })
    expect(sent).toEqual([])
  })
})
