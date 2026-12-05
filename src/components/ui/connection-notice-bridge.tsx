'use client'

/**
 * 连接事件 → Sonner 通知的挂载点
 *
 * 与 `SystemNotificationBridge` 同一模式的薄壳：队列语义全部在
 * notificationStore（边沿判定在 `lib/notifications/connection-bridge.ts`），
 * 这里只提供 statusStore 的订阅对与按 locale 取好的文案。
 * 文案与状态胶囊共用同一批 `status.*` 字典键 —— 同一状态两种呈现，
 * 不说两套话；语言切换时桥随 effect 重建，相位按当前快照重判，不会补发。
 */

import { useEffect } from 'react'
import { statusStore } from '@/lib/status/store'
import { notificationStore } from '@/lib/notifications/store'
import { createConnectionNoticeBridge } from '@/lib/notifications/connection-bridge'
import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config'
import { t } from '@/lib/i18n/dictionary'

export interface ConnectionNoticeBridgeProps {
  locale?: Locale
}

export function ConnectionNoticeBridge({ locale = DEFAULT_LOCALE }: ConnectionNoticeBridgeProps) {
  useEffect(() => {
    return createConnectionNoticeBridge({
      subscribe: statusStore.subscribe,
      getSnapshot: statusStore.getSnapshot,
      notify: notificationStore.notify,
      copy: {
        offline: { level: 'error', title: t(locale, 'status.offline') },
        realtime: { level: 'warning', title: t(locale, 'status.realtime') },
        recovered: { level: 'success', title: t(locale, 'status.recovered') },
      },
    })
  }, [locale])

  return null
}
