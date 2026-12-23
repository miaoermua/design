'use client'

import { useEffect, useState, type ReactNode } from 'react'
import type { ThemeSocialIcon } from '@/core/config/theme'
import { probeFavicon } from '@/lib/favicon-probe'
import { SocialIcon } from '@/components/ui/social-icon'

/**
 * 订阅渠道图标
 *
 * 两级来源，与产品约定一致：
 *   1. **配置声明的 `icon`**（builtin / css / iconify，走 `SocialIcon` 同一套
 *      解析与降级）——站长明确指定了就用它，哪怕链接后面还有 favicon；
 *   2. **该地址的 favicon**——自定义入口多半只写一个 `url`，Telegram 这类
 *      常见服务本身就带图标，不再要求站长手写一份。
 *
 * favicon 的探测路径 / 顺序 / 按 origin 缓存全部来自 `lib/favicon-probe`，
 * 与正文链接前置图标是同一套——两处各写一份清单迟早会走岔。
 *
 * 没有 URL（邮件 / 通知）、URL 不是 http(s)、或整轮探测全失败时，回落到
 * 调用方给的 `fallbackIcon`（内置几何 SVG）。探测期间渲染同一枚兜底图标，
 * 不占位不跳动：订阅选择器只有一行高，布局稳定性比「先空着再弹出」更要紧。
 */
export interface SubscribeIconProps {
  /** 配置声明的图标；null 时走 favicon 回落 */
  icon: ThemeSocialIcon | null
  /** 用来探 favicon 的地址；null / 非 http(s) 时直接不用探测 */
  url: string | null
  /** 探测失败或没有 URL 时的内置图标 */
  fallbackIcon: ThemeSocialIcon
}

/** 从地址取 origin；不是 http(s) 绝对地址就返回 null（站内 `/feed` 不探） */
function originOf(url: string | null): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.origin
  } catch {
    return null
  }
}

export function SubscribeIcon({ icon, url, fallbackIcon }: SubscribeIconProps) {
  const origin = icon ? null : originOf(url)
  /**
   * 结果连同「是哪个 origin 的」一起存。
   *
   * 不能只存一个 `string | null`：选择器切换渠道时，触发器的 `SubscribeIcon`
   * 是同一个实例（位置没变），只存 src 的话上一次渠道探到的 favicon 会一直
   * 挂在新渠道头上——选了 Folo 再切 RSS，RSS 的触发器会显示 Folo 的图标。
   * 按 origin 对上才算数，切换瞬间自然回落到兜底图标，不需要在 effect 里
   * 清 state（那还会多一轮渲染）。
   */
  const [probed, setProbed] = useState<{ origin: string; src: string } | null>(null)
  const favicon = probed && probed.origin === origin ? probed.src : null

  useEffect(() => {
    if (!origin) return
    const controller = new AbortController()
    // probeFavicon 的 signal 只中止「本次等待」，共享的探测任务继续跑完进缓存
    void probeFavicon(origin, controller.signal).then((src) => {
      if (src) setProbed({ origin, src })
    })
    return () => controller.abort()
  }, [origin])

  /**
   * 尺寸统一收在一个固定方框里，**不把尺寸交给内部元素**。
   *
   * 三种来源的自然尺寸各不相同：tailwind 图标是 `1em`（跟着所在文字的字号
   * 走，选择器里是 13px、正文里是 15px 就凑不到一起）、内置 SVG 是 24×24
   * 的 viewBox、favicon 是站点自己给的任意尺寸（16/32/48…）。逐个调大小
   * 永远调不齐；把外框钉成 1rem 方块、内部一律 `100%`，三者看上去才一样大。
   */
  let glyph: ReactNode
  if (icon) {
    glyph = <SocialIcon icon={icon} className="subscribe-icon__glyph" />
  } else if (favicon) {
    glyph = (
      <img
        src={favicon}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="subscribe-icon__glyph"
      />
    )
  } else {
    glyph = <SocialIcon icon={fallbackIcon} className="subscribe-icon__glyph" />
  }

  return <span className="subscribe-icon">{glyph}</span>
}
