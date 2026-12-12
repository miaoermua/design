'use client'

import { cn } from '@/lib/utils/cn'
import { useRef, useState } from 'react'
import { SubscribeModal } from '@/components/ui/subscribe-modal'
import type { SubscribeOptions } from '@/features/interactions'
import { useLocale } from '@/lib/i18n/client'
import { t } from '@/lib/i18n/dictionary'
import { notify } from '@/lib/notifications/store'

interface HomeMoreProps {
  /** 站点总「喜欢」数；null = 后端没给，界面上不显示计数 */
  siteLikeCount: number | null
  /** 订阅选项；null = 交互模块已关闭 */
  subscribeOptions: SubscribeOptions | null
}

/**
 * 首页最底部那排入口
 *
 * 与 Shiro 一致（`apps/web/src/app/[locale]/(home)/components/Windsock.tsx`）：
 * 「喜欢本站」和「订阅」是**组件内置的固定两个按钮**，不读任何主题配置，
 * 也不存在「配置了别的条目就把它们顶掉」的路径。自定义入口归页脚的
 * `footer.linkSections`，这里不掺和。
 *
 * 按钮外壳沿用 `.folio-btn` 组件族，只负责排布，不改按钮本身的样式。
 */
export function HomeMore({ siteLikeCount, subscribeOptions }: HomeMoreProps) {
  return (
    <div className="home-more" role="group">
      <LikeEntry initialCount={siteLikeCount} />
      <SubscribeEntry subscribeOptions={subscribeOptions} />
    </div>
  )
}

/**
 * 订阅入口
 *
 * 点击打开公有的 SubscribeModal 弹窗，合并了邮件表单、RSS、频道和浏览器通知
 * 四种渠道。不再自己管 popover 面板——弹窗内部处理所有订阅交互。
 */
function SubscribeEntry({ subscribeOptions }: { subscribeOptions: SubscribeOptions | null }) {
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className="folio-btn folio-btn--secondary home-more__entry"
      >
        <i className={cn('size-[0.95rem]', 'i-mingcute-rss-line')} />
        <span>{t(locale, 'home.moreSubscribe')}</span>
      </button>

      <SubscribeModal
        types={subscribeOptions?.types ?? []}
        channels={subscribeOptions?.channels ?? []}
        open={open}
        onClose={() => setOpen(false)}
        returnFocusRef={triggerRef}
      />
    </>
  )
}

type LikeState = 'idle' | 'pending' | 'done'
/**
 * 喜欢本站
 *
 * core 用 Redis 记录 IP + 日期，重复提交返回 400「Once a day is enough」。
 * 服务端路由把这个 400 归一成 `already`：那是**成功过的状态**，
 * 不该弹红色报错，所以这里同样落到「已喜欢」。
 */
function LikeEntry({ initialCount }: { initialCount: number | null }) {
  const locale = useLocale()
  const [state, setState] = useState<LikeState>('idle')
  const [count, setCount] = useState<number | null>(initialCount)

  const handleLike = async () => {
    if (state !== 'idle') return
    setState('pending')

    try {
      const response = await fetch('/api/interactions/like-site', { method: 'POST' })
      if (!response.ok) throw new Error(String(response.status))

      const result = (await response.json()) as { status?: string }

      if (result.status === 'ok') {
        setState('done')
        setCount((prev) => (prev === null ? prev : prev + 1))
        notify({ level: 'success', title: t(locale, 'home.moreLikeThanks') })
        return
      }

      if (result.status === 'already') {
        setState('done')
        notify({ level: 'info', title: t(locale, 'home.moreLikeAlready') })
        return
      }

      setState('idle')
      notify({ level: 'error', title: t(locale, 'notify.likeFailed') })
    } catch {
      setState('idle')
      notify({ level: 'error', title: t(locale, 'notify.likeFailed') })
    }
  }

  return (
    <button
      type="button"
      onClick={handleLike}
      disabled={state === 'pending'}
      aria-pressed={state === 'done'}
      className="folio-btn folio-btn--secondary home-more__entry"
    >
      <i
        className={cn(
          'size-[0.95rem]',
          state === 'done' ? 'i-mingcute-heart-fill' : 'i-mingcute-heart-line',
        )}
      />
      <span>{state === 'done' ? t(locale, 'home.moreLiked') : t(locale, 'home.moreLike')}</span>
      {count !== null ? (
        <span className="home-more__count" aria-hidden="true">
          {count.toLocaleString('zh-CN')}
        </span>
      ) : null}
    </button>
  )
}
