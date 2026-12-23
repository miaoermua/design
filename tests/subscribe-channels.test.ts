import { describe, expect, it } from 'vitest'
import { parseThemeConfig } from '@/core/config/theme'
import { buildSubscribeOptions } from '@/features/interactions'

/**
 * 订阅选项的构建规则
 *
 * 弹窗是「选择器 + 限高正文」。选择器里每一行都来自 `buildSubscribeOptions`：
 *   1. 顺序固定：本站（邮件）→ RSS → 浏览器通知 → Folo（若配置）→ 自定义项；
 *   2. 没有订阅总开关（`subscribe.enabled` 被忽略，订阅是固定能力）；
 *      本站 / RSS / 浏览器通知默认开启；**Folo 默认关闭**且必须有地址才出现
 *      （它是站长自己选的第三方入口，不是本站的默认订阅方式）；
 *   3. 内置项可以被配置关掉；
 *   4. 自定义项只能来自 `theme.subscribe.items`，Telegram 这类渠道不硬编码；
 *   5. 老配置 `social.items[].channel: true` 仍然生效（已弃用），排在最后；
 *   6. 邮件能力不可用时，本站这一项整条不出现。
 */

const CAPABILITY = { enabled: true, types: ['post_c', 'note_c'] as ('post_c' | 'note_c')[] }

function theme(subscribe: unknown, social?: unknown) {
  return parseThemeConfig({ subscribe, social })
}

function ids(input: unknown, social?: unknown, capability = CAPABILITY) {
  return buildSubscribeOptions(theme(input, social), capability, 'zh-CN').options.map((o) => o.id)
}

const TELEGRAM = {
  title: 'Telegram 频道',
  url: 'https://t.me/folio_demo',
  icon: { type: 'builtin', name: 'telegram' },
  color: '#0088CC',
  description: '在 Telegram 里跟进更新。',
}

describe('buildSubscribeOptions：顺序与默认值', () => {
  it('默认只有 本站 → RSS → 浏览器通知：Folo 不配置就不出现', () => {
    expect(ids({})).toEqual(['email', 'rss', 'notifications'])
  })

  it('内置项的默认标题来自 i18n，正文是渲染好的 HTML', () => {
    const options = buildSubscribeOptions(theme({}), CAPABILITY, 'zh-CN').options
    const email = options.find((o) => o.id === 'email')!
    const rss = options.find((o) => o.id === 'rss')!

    expect(email.title).toBe('本站')
    expect(email.kind).toBe('email')
    expect(email.bodyHtml).toContain('<p>')
    expect(rss.bodyHtml).toContain('href="/feed"')
    expect(rss.url).toBe('/feed')
    expect(rss.external).toBe(false)
  })

  it('Folo 只有配置了地址才出现，排在默认三项之后、自定义项之前', () => {
    expect(ids({ folo: { enabled: true, url: 'https://app.folo.is/' } })).toEqual([
      'email',
      'rss',
      'notifications',
      'folo',
    ])
    expect(
      ids({
        folo: { enabled: true, url: 'https://app.folo.is/' },
        items: [TELEGRAM],
      }),
    ).toEqual(['email', 'rss', 'notifications', 'folo', 'custom:0'])
    const folo = buildSubscribeOptions(
      theme({ folo: { enabled: true, url: 'https://app.folo.is/' } }),
      CAPABILITY,
      'zh-CN',
    ).options.find((o) => o.id === 'folo')!

    expect(folo.kind).toBe('link')
    expect(folo.url).toBe('https://app.folo.is/')
    expect(folo.external).toBe(true)
  })

  it('Folo 只写 enabled 不写地址仍然不出现，不凭空补默认链接', () => {
    expect(ids({ folo: { enabled: true } })).toEqual(['email', 'rss', 'notifications'])
  })

  it('Folo 默认关闭：写了地址但不写 enabled 也不出现', () => {
    expect(ids({ folo: { url: 'https://app.folo.is/' } })).toEqual([
      'email',
      'rss',
      'notifications',
    ])
  })

  it('Folo 地址非法时不出现', () => {
    expect(ids({ folo: { enabled: true, url: 'javascript:alert(1)' } })).toEqual([
      'email',
      'rss',
      'notifications',
    ])
  })

  it('配置的 title / description 覆盖默认值，其余项不受影响', () => {
    const options = buildSubscribeOptions(
      theme({ rss: { title: '订阅源', description: '**复制**这个地址' } }),
      CAPABILITY,
      'zh-CN',
    ).options
    const rss = options.find((o) => o.id === 'rss')!

    expect(rss.title).toBe('订阅源')
    expect(rss.bodyHtml).toContain('<strong>复制</strong>')
    expect(options.find((o) => o.id === 'email')!.title).toBe('本站')
  })

  it('en 语言的默认标题与正文是英文', () => {
    const options = buildSubscribeOptions(theme({}), CAPABILITY, 'en').options
    expect(options.find((o) => o.id === 'notifications')!.title).toBe('Browser notifications')
    expect(options.find((o) => o.id === 'email')!.title).toBe('This site')
  })
})

describe('buildSubscribeOptions：关闭与能力', () => {
  it('enabled: false 的内置项从选择器里消失', () => {
    expect(ids({ notifications: { enabled: false }, rss: { enabled: false } })).toEqual(['email'])
  })

  it('没有订阅总开关：配置里写 subscribe.enabled: false 也不生效，默认几项照常', () => {
    const result = buildSubscribeOptions(
      theme({ enabled: false, items: [TELEGRAM] }),
      CAPABILITY,
      'zh-CN',
    )
    expect(result.options.map((o) => o.id)).toEqual(['email', 'rss', 'notifications', 'custom:0'])
    expect(result.enabled).toBe(true)
  })

  it('一条渠道都不剩时 enabled 为 false（弹窗退回欢迎语）', () => {
    const result = buildSubscribeOptions(
      theme({
        email: { enabled: false },
        rss: { enabled: false },
        notifications: { enabled: false },
      }),
      CAPABILITY,
      'zh-CN',
    )
    expect(result.options).toEqual([])
    expect(result.enabled).toBe(false)
  })

  it('邮件能力不可用时「本站」整条不出现，其它项照常', () => {
    const options = buildSubscribeOptions(theme({}), { enabled: false, types: [] }, 'zh-CN')
    expect(options.options.map((o) => o.id)).toEqual(['rss', 'notifications'])
    expect(options.types).toEqual([])
  })

  it('邮件能力只有一种类型时只透传那一种', () => {
    const options = buildSubscribeOptions(theme({}), { enabled: true, types: ['post_c'] }, 'zh-CN')
    expect(options.types).toEqual(['post_c'])
  })

  it('自定义项配置了但邮件能力不可用时，本站仍然缺席', () => {
    const options = buildSubscribeOptions(
      theme({ items: [TELEGRAM] }),
      { enabled: false, types: [] },
      'zh-CN',
    )
    expect(options.options.map((o) => o.id)).toEqual(['rss', 'notifications', 'custom:0'])
  })
})

describe('buildSubscribeOptions：自定义项', () => {
  it('Telegram 这类自定义入口来自配置，排在浏览器通知之后', () => {
    const options = buildSubscribeOptions(theme({ items: [TELEGRAM] }), CAPABILITY, 'zh-CN')
    const tg = options.options.at(-1)!

    expect(tg).toMatchObject({
      id: 'custom:0',
      kind: 'link',
      title: 'Telegram 频道',
      url: 'https://t.me/folio_demo',
      external: true,
      color: '#0088CC',
      legacy: false,
    })
    expect(tg.icon).toEqual({ type: 'builtin', name: 'telegram' })
    expect(tg.bodyHtml).toContain('Telegram')
  })

  it('自定义项没有描述时给出兜底说明，而不是空白正文', () => {
    const options = buildSubscribeOptions(
      theme({ items: [{ title: 'tg', url: 'https://t.me/x' }] }),
      CAPABILITY,
      'zh-CN',
    )
    expect(options.options.at(-1)!.bodyHtml).toContain('<p>')
  })

  it('非法地址（缺协议 / javascript: / mailto:）的自定义项被跳过', () => {
    const options = buildSubscribeOptions(
      theme({
        items: [
          { title: 'a', url: 't.me/x' },
          { title: 'b', url: 'javascript:alert(1)' },
          { title: 'c', url: 'mailto:i@example.com' },
          { title: 'ok', url: 'https://t.me/ok' },
        ],
      }),
      CAPABILITY,
      'zh-CN',
    )
    expect(
      options.options.filter((o) => o.kind === 'link' && o.id.startsWith('custom')),
    ).toHaveLength(1)
    expect(options.options.at(-1)!.url).toBe('https://t.me/ok')
  })

  it('超过上限的条目被截断到 12 条', () => {
    const items = Array.from({ length: 20 }, (_, i) => ({
      title: `频道 ${i}`,
      url: `https://t.me/ch_${i}`,
    }))
    const custom = buildSubscribeOptions(theme({ items }), CAPABILITY, 'zh-CN').options.filter(
      (o) => o.id.startsWith('custom:'),
    )
    expect(custom).toHaveLength(12)
  })
})

describe('buildSubscribeOptions：老的 social.channel 兼容', () => {
  const SOCIAL = {
    enabled: true,
    items: [
      {
        title: 'GitHub',
        url: 'https://github.com/miaoermua',
        icon: { type: 'builtin', name: 'github' },
      },
      {
        title: 'Telegram 频道',
        url: 'https://t.me/folio_demo',
        icon: { type: 'builtin', name: 'telegram' },
        color: '#0088CC',
        channel: true,
      },
      { title: '邮箱', url: 'mailto:i@miaoer.net', channel: true },
    ],
  }

  it('channel: true 的 http(s) 项仍然进入选择器，排在 subscribe.items 之后', () => {
    const options = buildSubscribeOptions(
      theme({ items: [{ title: 'Discord', url: 'https://discord.gg/x' }] }, SOCIAL),
      CAPABILITY,
      'zh-CN',
    ).options
    const legacy = options.filter((o) => o.legacy)

    expect(legacy).toHaveLength(1)
    expect(legacy[0]).toMatchObject({
      id: 'channel:1',
      title: 'Telegram 频道',
      url: 'https://t.me/folio_demo',
      external: true,
      color: '#0088CC',
    })
    // 自定义项在兼容项之前
    expect(options.map((o) => o.id).slice(-2)).toEqual(['custom:0', 'channel:1'])
  })

  it('mailto 不算频道；社交链接不会被顺手带进来', () => {
    const options = buildSubscribeOptions(theme({}, SOCIAL), CAPABILITY, 'zh-CN').options
    const legacy = options.filter((o) => o.legacy)

    expect(legacy.map((o) => o.title)).toEqual(['Telegram 频道'])
    expect(options.some((o) => o.title === 'GitHub')).toBe(false)
  })

  it('social 关闭时兼容项为空', () => {
    const options = buildSubscribeOptions(
      theme({}, { ...SOCIAL, enabled: false }),
      CAPABILITY,
      'zh-CN',
    ).options
    expect(options.filter((o) => o.legacy)).toEqual([])
  })
})

describe('parseSubscribe：配置解析', () => {
  it('未配置时整套取默认：本站 / RSS / 通知开启，Folo 关闭，没有自定义项', () => {
    const subscribe = parseThemeConfig({}).subscribe
    expect(subscribe.email.enabled).toBe(true)
    expect(subscribe.folo.enabled).toBe(false)
    expect(subscribe.rss.enabled).toBe(true)
    expect(subscribe.notifications.enabled).toBe(true)
    expect(subscribe.items).toEqual([])
    expect(subscribe.folo.url).toBeNull()
  })

  it('描述按 2000 字截断，标题按 32 字截断，不会整条丢弃', () => {
    const subscribe = parseThemeConfig({
      subscribe: {
        rss: { title: 'x'.repeat(80), description: 'y'.repeat(2500) },
      },
    }).subscribe
    expect(subscribe.rss.title).toHaveLength(32)
    expect(subscribe.rss.description).toHaveLength(2000)
    expect(subscribe.rss.enabled).toBe(true)
  })

  it('自定义项按 URL 去重，重复的只留第一条；非法图标被降级为 null', () => {
    const subscribe = parseThemeConfig({
      subscribe: {
        items: [
          { title: 'A', url: 'https://t.me/a', icon: { type: 'builtin', name: 'telegram' } },
          { title: 'A 重复', url: 'https://t.me/a' },
          { title: 'B', url: 'https://t.me/b', icon: { type: 'css', name: 'fa" onload="x' } },
        ],
      },
    }).subscribe
    expect(subscribe.items.map((item) => item.title)).toEqual(['A', 'B'])
    expect(subscribe.items[1]?.icon).toBeNull()
  })

  it('folo 地址非法时回落到 null（等于没配，不出现），不保留坏链接', () => {
    const junk = parseThemeConfig({
      subscribe: { folo: { url: 'javascript:alert(1)' } },
    }).subscribe
    const relative = parseThemeConfig({
      subscribe: { folo: { url: '//evil.example/' } },
    }).subscribe
    expect(junk.folo.url).toBeNull()
    expect(relative.folo.url).toBeNull()
  })
})
