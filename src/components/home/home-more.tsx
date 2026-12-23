'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { SocialIcon } from '@/components/ui/social-icon'
import { SubscribeModal } from '@/components/ui/subscribe-modal'
import type { ThemeHomepageMoreItem } from '@/core/config/theme'
import type { SubscribeOptions } from '@/features/interactions'
import { useLocale } from '@/lib/i18n/client'
import { t } from '@/lib/i18n/dictionary'
import { notify } from '@/lib/notifications/store'
import { cn } from '@/lib/utils/cn'

interface HomeMoreProps {
  /** 主题配置里的自定义入口（站内路径或外部地址）；没有就只渲染两个内置入口 */
  items: ThemeHomepageMoreItem[]
  /** 交互模块开关；关掉时两个内置入口不渲染，只剩自定义链接 */
  interactionsEnabled: boolean
  /** 站点总「喜欢」数；null = 后端没给，界面上不显示计数 */
  siteLikeCount: number | null
  /** 订阅选项；null = 交互模块已关闭 */
  subscribeOptions: SubscribeOptions | null
}

/**
 * 首页最底部那组入口
 *
 * 对齐 Shiro 的 Windsock（`apps/web/src/app/[locale]/(home)/components/Windsock.tsx`）：
 * - 上排是 `homepage.more.items` 的自定义链接，无边框，hover 只向上抬一下
 * - 下排是组件内置的固定两个入口（点赞 + 订阅），独立一行色块按钮、不加动画；
 *   它们不吃配置，写什么、写不写 `items` 都不会让它们消失或换位
 *
 * 首页不再渲染「更多」标题，版面由这两排自己撑起来。
 */
export function HomeMore({
  items,
  interactionsEnabled,
  siteLikeCount,
  subscribeOptions,
}: HomeMoreProps) {
  return (
    <div className="home-more" role="group">
      {items.length > 0 ? (
        <ul className="home-more__links">
          {items.map((item) => (
            <li key={`${item.title}-${item.url}`}>
              <LinkEntry item={item} />
            </li>
          ))}
        </ul>
      ) : null}
      {interactionsEnabled ? (
        <div className="home-more__actions">
          <LikeEntry initialCount={siteLikeCount} />
          <SubscribeEntry subscribeOptions={subscribeOptions} />
        </div>
      ) : null}
    </div>
  )
}

/** 自定义链接：站内路径走客户端路由，外部地址新标签打开 */
function LinkEntry({ item }: { item: ThemeHomepageMoreItem }) {
  const internal = item.url.startsWith('/') && !item.url.startsWith('//')
  const style = item.color ? { color: item.color } : undefined

  if (internal) {
    return (
      <Link href={item.url} style={style} className="home-more__link">
        <MoreIcon item={item} />
        <span>{item.title}</span>
      </Link>
    )
  }

  return (
    <a
      href={item.url}
      target="_blank"
      rel="noreferrer noopener"
      style={style}
      className="home-more__link"
    >
      <MoreIcon item={item} />
      <span>{item.title}</span>
    </a>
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
        className="home-more__action"
      >
        <i className={cn('size-[1rem]', 'i-mingcute-rss-line')} />
        <span>{t(locale, 'home.moreSubscribe')}</span>
      </button>

      <SubscribeModal
        types={subscribeOptions?.types ?? []}
        options={subscribeOptions?.options ?? []}
        siteName={subscribeOptions?.siteName ?? null}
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
      className="home-more__action home-more__action--like"
    >
      <i
        className={cn(
          'size-[1rem]',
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

function MoreIcon({ item }: { item: ThemeHomepageMoreItem }) {
  if (!item.icon) return <i className={cn('size-[1.125rem]', 'i-mingcute-link-line')} />
  return <SocialIcon icon={item.icon} className="size-[1.125rem]" />
}
