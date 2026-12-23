'use client'

import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import type { SubscribeType } from '@/lib/api/contracts/v2/interaction'
import type { SubscribeOption } from '@/features/interactions'
import { ICON } from '@/components/ui/icons'
import { ResponsiveDialog } from '@/components/ui/responsive-dialog'
import { DialogHeader } from '@/components/ui/dialog'
import { SubscribeIcon } from '@/components/ui/subscribe-icon'
import { useLocale } from '@/lib/i18n/client'
import type { Locale } from '@/lib/i18n/config'
import { t, type MessageKey } from '@/lib/i18n/dictionary'
import { notify } from '@/lib/notifications/store'
import { systemNotifications, type SystemNotifyState } from '@/lib/notifications/system'
import { cn } from '@/lib/utils/cn'

/** 只存字典键：文案在渲染时按当前 locale 取 */
const TYPE_LABEL: Record<SubscribeType, MessageKey> = {
  post_c: 'subscribe.post',
  note_c: 'subscribe.note',
}

type EmailStatus = 'idle' | 'submitting' | 'sent' | 'failed'

export interface SubscribeModalProps {
  /** 后端允许的订阅类型；为空时邮件项不渲染表单 */
  types: SubscribeType[]
  /** 选择器里的全部选项（服务端已按语言预渲染好正文 HTML） */
  options: SubscribeOption[]
  /** 站点名：选择器旁显示「订阅到 [icon 渠道] @站点名」，null 时省略 */
  siteName?: string | null
  /** 控制弹窗显隐 */
  open: boolean
  /** 关闭回调 */
  onClose: () => void
  /** 关闭后把焦点还给触发元素 */
  returnFocusRef?: React.RefObject<HTMLElement | null>
}

/**
 * 公有订阅弹窗
 *
 * 结构是「选择器 + 限高正文 + 右下角按钮」：
 *   - 选择器是一枚单选菜单（`选择「icon 本站」订阅），样式与交互照页脚的
 *     语言切换（`footer-lang`）：`role=menu` + `menuitemradio`，方向键移动；
 *   - 选中项的正文来自服务端预渲染的 `bodyHtml`（markdown 已清洗），限高
 *     内部滚动，不把弹窗撑高；
 *   - 本站（邮件）项右下角是「订阅」，提交表单；其它项是「前往」外链；
 *     浏览器通知项是「开启 / 已开启」。
 *
 * **两种外壳**：桌面是 Dialog（floating 浮层）；手机是 BottomSheet 贴底托盘。
 * 两者共用同一份内容（DialogHeader + `.folio-dialog__body`），所以排版一致。
 */
export function SubscribeModal({
  types,
  options,
  siteName = null,
  open,
  onClose,
  returnFocusRef,
}: SubscribeModalProps) {
  const locale = useLocale()
  const titleId = useId()
  const formId = useId()
  const [status, setStatus] = useState<EmailStatus>('idle')
  const [message, setMessage] = useState<string | null>(null)

  /**
   * 当前选中的选项 id。
   *
   * 用「用户点过的」而不是「当前可用」来存：选项列表从 open 切换时不丢选择，
   * 只有选中的 id 已经不在列表里才回到第一项。这样「打开弹窗默认是本站」
   * 与「切到别的渠道再关掉重开」都符合直觉。
   */
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const activeId =
    selectedId && options.some((option) => option.id === selectedId)
      ? selectedId
      : (options[0]?.id ?? null)
  const active = useMemo(
    () => options.find((option) => option.id === activeId) ?? null,
    [options, activeId],
  )

  /**
   * 关闭：清掉邮件状态与报错。
   *
   * 放在关闭回调里，而不是 `useEffect(() => { if (!open) ... })`：
   * 在 effect 里同步 setState 会多一轮渲染，React 的 lint 也直接拦。
   * 弹窗关闭只有这一条路（按钮 / Esc / 遮罩 / 托盘），走这里都清得到。
   */
  const handleClose = useCallback(() => {
    setStatus('idle')
    setMessage(null)
    onClose()
  }, [onClose])

  const handleSubmit = useCallback(
    async (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      if (status === 'submitting' || status === 'sent') return

      const form = event.currentTarget
      const data = new FormData(form)
      const email = String(data.get('email') ?? '').trim()
      const selected = types.filter((type) => data.get(`type-${type}`) === 'on')

      if (selected.length === 0) {
        setStatus('failed')
        setMessage(t(locale, 'subscribe.errorChoose'))
        return
      }

      setStatus('submitting')
      setMessage(null)

      try {
        const response = await fetch('/api/interactions/subscribe', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, types: selected }),
        })
        if (!response.ok) throw new Error(String(response.status))

        setStatus('sent')
        setMessage(t(locale, 'subscribe.success'))
        notify({ level: 'success', title: t(locale, 'subscribe.successToast') })
        form.reset()
      } catch {
        setStatus('failed')
        setMessage(t(locale, 'subscribe.failed'))
        notify({ level: 'error', title: t(locale, 'subscribe.failedToast') })
      }
    },
    [types, locale, status],
  )

  /** 两种外壳共用同一份内容：头部与内容区都是 Dialog 原语的结构件 */
  const header = (showClose: boolean) => (
    <DialogHeader
      titleId={titleId}
      title={t(locale, 'subscribe.heading')}
      closeLabel={t(locale, 'subscribe.close')}
      onClose={handleClose}
      showClose={showClose}
    />
  )

  const body: ReactNode = (
    /* 内容区：唯一的滚动区（`data-sheet-scroll` 告诉托盘手势层：
       这块里的向下拖是滚动，不发起关闭）。选择器不在限高区内，
       所以它的菜单不会被限高区裁切。 */
    <div className="folio-dialog__body subscribe-modal__body" data-sheet-scroll="">
      {options.length === 0 ? (
        <p className="subscribe-modal__welcome">{t(locale, 'subscribe.welcome')}</p>
      ) : (
        <>
          <div className="subscribe-picker">
            {/* 「在 [icon 本站] 订阅 @站点名字」：选择器是句子里的一个词，
                站点名跟在后面；没拿到站点名时只留选择器 */}
            <div className="subscribe-picker__line">
              <span className="subscribe-picker__lead">{t(locale, 'subscribe.pickerVerb')}</span>
              <SubscribePicker
                options={options}
                active={active}
                locale={locale}
                onSelect={(id) => {
                  setSelectedId(id)
                  // 切渠道后，上一个渠道的邮件状态与报错不该跟着出现在新正文下
                  setStatus('idle')
                  setMessage(null)
                }}
              />
              <span className="subscribe-picker__lead">{t(locale, 'subscribe.pickerTail')}</span>
              {siteName ? (
                <span className="subscribe-picker__site" title={siteName}>
                  @{siteName}
                </span>
              ) : null}
            </div>

            <div className="subscribe-panel">
              {active?.kind === 'email' ? (
                <form id={formId} onSubmit={handleSubmit} className="subscribe-modal__form">
                  <SubscribeBody html={active.bodyHtml} />
                  {types.length > 0 ? (
                    <>
                      <label htmlFor={`${formId}-email`} className="sr-only">
                        {t(locale, 'subscribe.emailPlaceholder')}
                      </label>
                      <input
                        id={`${formId}-email`}
                        name="email"
                        type="email"
                        required
                        autoComplete="off"
                        placeholder={t(locale, 'subscribe.emailPlaceholder')}
                        disabled={status === 'sent'}
                        className="folio-input"
                      />

                      <fieldset className="subscribe-modal__types">
                        <legend className="sr-only">{t(locale, 'subscribe.contentLabel')}</legend>
                        {types.map((type) => (
                          <label key={type} className="subscribe-modal__type-label">
                            <input
                              type="checkbox"
                              name={`type-${type}`}
                              defaultChecked
                              className="subscribe-modal__checkbox"
                            />
                            {t(locale, TYPE_LABEL[type])}
                          </label>
                        ))}
                      </fieldset>
                    </>
                  ) : null}
                </form>
              ) : active?.kind === 'notifications' ? (
                <div className="subscribe-modal__form">
                  <SubscribeBody html={active.bodyHtml} />
                  <NotifySection locale={locale} />
                </div>
              ) : active ? (
                <div className="subscribe-modal__form">
                  <SubscribeBody html={active.bodyHtml} />
                  {active.url ? (
                    <p className="subscribe-modal__address">
                      <code>{active.url}</code>
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>

          {message ? (
            <p
              role={status === 'failed' ? 'alert' : 'status'}
              className={cn(
                'subscribe-modal__message',
                status === 'failed' && 'subscribe-modal__message--error',
              )}
            >
              {message}
            </p>
          ) : null}

          <div className="subscribe-modal__actions">
            {active?.kind === 'email' ? (
              <button
                type="submit"
                form={formId}
                disabled={status === 'submitting' || status === 'sent'}
                className="folio-btn folio-btn--primary"
              >
                {status === 'submitting'
                  ? t(locale, 'subscribe.sending')
                  : status === 'sent'
                    ? t(locale, 'subscribe.sent')
                    : t(locale, 'subscribe.button')}
              </button>
            ) : active?.kind === 'notifications' ? (
              <NotifyButton locale={locale} />
            ) : active?.url && active.external ? (
              <a
                href={active.url}
                target="_blank"
                rel="noopener noreferrer"
                className="folio-btn folio-btn--primary"
              >
                {t(locale, 'subscribe.go')}
              </a>
            ) : active?.url ? (
              <Link href={active.url} className="folio-btn folio-btn--primary">
                {t(locale, 'subscribe.go')}
              </Link>
            ) : null}
          </div>
        </>
      )}
    </div>
  )

  return (
    <ResponsiveDialog
      open={open}
      labelledBy={titleId}
      onClose={handleClose}
      returnFocusRef={returnFocusRef}
      size="sm"
      variant="floating"
      className="subscribe-modal"
      sheetClassName="subscribe-modal"
      sheetHandleLabel={t(locale, 'subscribe.close')}
      sheetTopContent={header(false)}
    >
      {({ showClose }) => (
        <>
          {showClose ? header(true) : null}
          {body}
        </>
      )}
    </ResponsiveDialog>
  )
}

/* ── 选择器 ─────────────────────────────────────────────────────── */

/**
 * 单选菜单：触发器显示「icon + 当前渠道名 + 箭头」，点开是菜单。
 *
 * 交互照 `FooterLanguageSelect`（页脚语言切换）：`aria-haspopup="menu"`、
 * `role="menu"` + `menuitemradio` + `aria-checked`、方向键 / Home / End /
 * Escape / Tab、点击外部 pointerdown 关闭、打开后焦点落在当前项。
 *
 * 与页脚语言切换的差别只有两点：菜单**向下**弹（弹窗在视口里，向下不会被
 * 裁掉）；每个选项左边多一枚图标（配置 icon 或 favicon 回落）。
 */
function SubscribePicker({
  options,
  active,
  locale,
  onSelect,
}: {
  options: SubscribeOption[]
  active: SubscribeOption | null
  locale: Locale
  onSelect: (id: string) => void
}) {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const buttonId = useId()
  const menuId = useId()

  const close = useCallback((restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }, [])

  // 打开后把焦点放到当前项：键盘用户下一步就能用方向键换渠道
  useEffect(() => {
    if (!open) return
    const items = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]')
    const checked = menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')
    ;(checked ?? items?.[0])?.focus()
  }, [open])

  // 点击外部关闭：pointerdown 而不是 click，避免菜单先关、选项点落空
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (wrapperRef.current?.contains(event.target as Node)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape' && open) {
      // 选择器开着时 Esc 先收菜单，不连弹窗一起关
      event.preventDefault()
      event.stopPropagation()
      close(true)
      return
    }
    if (!open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        setOpen(true)
      }
      return
    }

    const items = [
      ...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? []),
    ]
    if (items.length === 0) return
    const index = items.indexOf(document.activeElement as HTMLElement)

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      const next = (index + step + items.length) % items.length
      items[next]?.focus()
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      items[event.key === 'Home' ? 0 : items.length - 1]?.focus()
    } else if (event.key === 'Tab') {
      setOpen(false)
    }
  }

  if (!active) return null

  return (
    <div className="subscribe-picker__wrapper" ref={wrapperRef} onKeyDown={onKeyDown}>
      <button
        type="button"
        id={buttonId}
        ref={triggerRef}
        className="subscribe-picker__trigger"
        aria-haspopup="menu"
        aria-label={`${t(locale, 'subscribe.picker')} · ${active.title}`}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <OptionIcon option={active} />
        <span className="subscribe-picker__name">{active.title}</span>
        <i
          aria-hidden="true"
          className={cn(
            'i-mingcute-down-line subscribe-picker__chevron',
            open && 'subscribe-picker__chevron--open',
          )}
        />
      </button>

      {open ? (
        <div
          id={menuId}
          ref={menuRef}
          role="menu"
          aria-labelledby={buttonId}
          className="subscribe-picker__menu"
        >
          {options.map((option) => {
            const checked = option.id === active.id
            return (
              <button
                key={option.id}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                className="subscribe-picker__option"
                data-active={checked ? 'true' : undefined}
                onClick={() => {
                  onSelect(option.id)
                  close(true)
                }}
              >
                <OptionIcon option={option} />
                <span className="subscribe-picker__option-title">{option.title}</span>
                {checked ? (
                  <i
                    aria-hidden="true"
                    className={cn('i-mingcute-check-line', 'subscribe-picker__check')}
                  />
                ) : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}

/**
 * 兜底图标：按渠道给语义图标，只有自定义入口才用「通用链接」。
 *
 * 之前这里一律回落 `unknown`（内置几何圆圈加号）——RSS 的地址是站内
 * `/feed`，不参与 favicon 探测，于是一直显示「+」，看着像 SVG 坏了。
 * 现在内置项各自有正确的兜底：邮件用信封、RSS 用 RSS 符号、通知用铃铛；
 * 自定义项（Telegram 等）若没有配置 icon，仍走 favicon 探测，探测不到
 * 才落到通用的链接图标。
 */
function OptionIcon({ option }: { option: SubscribeOption }) {
  const fallback =
    option.id === 'notifications'
      ? { type: 'css' as const, name: 'i-mingcute-notification-line' }
      : option.id === 'email'
        ? { type: 'css' as const, name: ICON.mail }
        : option.id === 'rss'
          ? { type: 'css' as const, name: 'i-mingcute-rss-line' }
          : { type: 'css' as const, name: ICON.link }

  // 尺寸由 `.subscribe-icon` 的固定 1rem 方框统一，触发器与菜单项共用同一枚
  return <SubscribeIcon icon={option.icon} url={option.url} fallbackIcon={fallback} />
}

/** 正文：服务端预渲染的已清洗 HTML（markdown → HTML） */
function SubscribeBody({ html }: { html: string }) {
  if (!html) return null
  return <div className="subscribe-body" dangerouslySetInnerHTML={{ __html: html }} />
}

/* ── 浏览器通知 ─────────────────────────────────────────────────── */

/** 状态 → 按钮文案：未开启时是动作（「开启」），其余是状态 */
function notifyLabel(state: SystemNotifyState, locale: Locale): string {
  switch (state) {
    case 'on':
      return t(locale, 'subscribe.notifyOn')
    case 'blocked':
      return t(locale, 'subscribe.notifyBlocked')
    case 'unsupported':
      return t(locale, 'subscribe.notifyUnsupported')
    default:
      return t(locale, 'subscribe.notifyEnable')
  }
}

/** 通知按钮：选择器里「浏览器通知」项的右下角动作 */
function NotifyButton({ locale }: { locale: Locale }) {
  const { state, toggle } = useNotifyState(locale)
  const disabled = state === 'blocked' || state === 'unsupported'

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={disabled}
      aria-pressed={state === 'on'}
      title={t(locale, 'subscribe.notifyHint')}
      className="folio-btn folio-btn--primary"
    >
      {notifyLabel(state, locale)}
    </button>
  )
}

/** 正文里的通知说明区：补一行当前状态，与按钮的可用性一致 */
function NotifySection({ locale }: { locale: Locale }) {
  const { state } = useNotifyState(locale)
  const hint =
    state === 'blocked'
      ? t(locale, 'subscribe.notifyDenied')
      : state === 'unsupported'
        ? t(locale, 'subscribe.notifyUnsupported')
        : t(locale, 'subscribe.notifyHint')

  return <p className="subscribe-modal__hint">{hint}</p>
}

/** 通知开关的共享状态逻辑：按钮与状态行同一份，不各自维护一份 state */
function useNotifyState(locale: Locale) {
  const [state, setState] = useState<SystemNotifyState>(() => systemNotifications.getState())

  const toggle = useCallback(async () => {
    if (state === 'on') {
      systemNotifications.disable()
      setState('off')
      notify({ level: 'info', title: t(locale, 'subscribe.notifyDisabled') })
      return
    }

    const next = await systemNotifications.enable()
    setState(next)

    if (next === 'on') {
      notify({ level: 'success', title: t(locale, 'subscribe.notifyEnabled') })
    } else if (next === 'blocked') {
      notify({
        level: 'warning',
        title: t(locale, 'subscribe.notifyDenied'),
        durationMs: 0,
      })
    } else if (next === 'unsupported') {
      notify({ level: 'info', title: t(locale, 'subscribe.notifyUnsupported') })
    }
  }, [locale, state])

  return { state, toggle }
}
