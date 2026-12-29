'use client'

import { useRef, useState } from 'react'
import type { SubscribeType } from '@/lib/api/contracts/v2/interaction'
import type { SubscribeOption } from '@/features/interactions'
import { SubscribeModal } from '@/components/ui/subscribe-modal'
import { useLocale } from '@/lib/i18n/client'
import { t } from '@/lib/i18n/dictionary'
import { cn } from '@/lib/utils/cn'

interface SubscribePanelProps {
  /** 后端允许的订阅类型；为空时邮件项不渲染表单 */
  types: SubscribeType[]
  /** 选择器里的全部选项（服务端已预渲染） */
  options: SubscribeOption[]
  /** 站点名：选择器旁显示「在 [渠道] 订阅 @站点名」 */
  siteName?: string | null
  className?: string
  /** 透传给触发按钮的类名（移动端等宽排布时加 flex-1 justify-center） */
  buttonClassName?: string
}

/**
 * 订阅入口按钮（阅读侧栏用）
 *
 * 点击后打开公有的 SubscribeModal 弹窗，不再自己管 popover 面板。
 * 保留 action-rail-button 样式，使按钮在侧栏中与其他操作按钮对齐。
 */
export function SubscribePanel({
  types,
  options,
  siteName = null,
  className,
  buttonClassName,
}: SubscribePanelProps) {
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)

  return (
    <div className={cn('relative', buttonClassName && '!contents', className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        data-action="subscribe"
        className={cn('action-rail-button', buttonClassName)}
      >
        <i className={cn('size-6', 'i-mingcute-mail-line')} />
        <span>{t(locale, 'subscribe.button')}</span>
      </button>

      <SubscribeModal
        types={types}
        options={options}
        siteName={siteName}
        open={open}
        onClose={() => setOpen(false)}
        returnFocusRef={triggerRef}
      />
    </div>
  )
}
