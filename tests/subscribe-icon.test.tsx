// @vitest-environment jsdom
import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ThemeSocialIcon } from '@/core/config/theme'
import { SubscribeIcon } from '@/components/ui/subscribe-icon'

/**
 * 订阅渠道图标
 *
 * 重点是「不管图标从哪来，都长在同一个 1rem 方框里」，以及配置了某一项的
 * icon 不会影响其它项的兜底图标——两类问题都曾实际出现过：
 *   - `SocialIcon` 的 css 分支把 `className` 丢了，tailwind 图标收不到方框
 *     的 `subscribe-icon__glyph`，只能按 1em 跟着字号走；
 *   - 兜底图标一律回落 `unknown`（圆圈加号），RSS 看着像 SVG 坏了。
 */

afterEach(cleanup)

describe('SubscribeIcon：尺寸统一', () => {
  it('配置了 builtin 图标：svg 带方框 glyph 类', () => {
    const { container } = render(
      <SubscribeIcon
        icon={{ type: 'builtin', name: 'telegram' }}
        url="https://t.me/folio_demo"
        fallbackIcon={{ type: 'css', name: 'i-mingcute-link-2-line' }}
      />,
    )
    const box = container.querySelector('.subscribe-icon')
    const glyph = box?.querySelector('svg')

    expect(box).not.toBeNull()
    expect(glyph).not.toBeNull()
    expect(glyph?.classList.contains('subscribe-icon__glyph')).toBe(true)
  })

  it('没有配置图标、地址是站内路径：兜底的 css 图标也带方框 glyph 类', () => {
    const { container } = render(
      <SubscribeIcon
        icon={null}
        url="/feed"
        fallbackIcon={{ type: 'css', name: 'i-mingcute-rss-line' }}
      />,
    )
    const box = container.querySelector('.subscribe-icon')
    const glyph = box?.querySelector('i')

    expect(glyph).not.toBeNull()
    // 这一条是回归：className 被 SocialIcon 丢掉时这里会缺类
    expect(glyph?.classList.contains('subscribe-icon__glyph')).toBe(true)
    expect(glyph?.classList.contains('i-mingcute-rss-line')).toBe(true)
  })

  it('没有配置图标、外部地址但 favicon 探测全失败（jsdom 里 Image 不触发 onload）：回落兜底图标', () => {
    const { container } = render(
      <SubscribeIcon
        icon={null}
        url="https://t.me/folio_demo"
        fallbackIcon={{ type: 'css', name: 'i-mingcute-link-2-line' }}
      />,
    )
    const glyph = container.querySelector('.subscribe-icon__glyph')

    expect(glyph).not.toBeNull()
    expect(container.querySelector('img')).toBeNull()
  })

  it('探测到 favicon 时用 img，且在同一方框里', async () => {
    // jsdom 不加载图片：把 Image 换成立即触发 onload 的桩，模拟探测成功
    const OriginalImage = globalThis.Image
    class FakeImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        queueMicrotask(() => this.onload?.())
      }
    }
    vi.stubGlobal('Image', FakeImage as unknown as typeof Image)

    const { container } = render(
      <SubscribeIcon
        icon={null}
        url="https://favicon-host.example/page"
        fallbackIcon={{ type: 'css', name: 'i-mingcute-link-2-line' }}
      />,
    )

    await waitFor(() => expect(container.querySelector('img')).not.toBeNull())
    const img = container.querySelector('img')
    // 外层仍是同一个方框：探测到的 favicon 和兜底图标占据同一块位置
    expect(container.querySelector('.subscribe-icon')?.contains(img)).toBe(true)
    vi.stubGlobal('Image', OriginalImage)
  })
})

describe('SubscribeIcon：切换渠道不串图标', () => {
  it('先探到 A 的 favicon，再切到没有 URL 的 B：不再显示 A 的图标', async () => {
    const OriginalImage = globalThis.Image
    class FakeImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        queueMicrotask(() => this.onload?.())
      }
    }
    vi.stubGlobal('Image', FakeImage as unknown as typeof Image)

    const FALLBACK: ThemeSocialIcon = { type: 'css', name: 'i-mingcute-rss-line' }
    const { container, rerender } = render(
      <SubscribeIcon
        icon={null}
        url="https://switch-host.example/feed"
        fallbackIcon={{ type: 'css', name: 'i-mingcute-link-2-line' }}
      />,
    )
    await waitFor(() => expect(container.querySelector('img')).not.toBeNull())

    // 同一实例换成站内地址：之前探到的 img 必须撤掉，回到兜底图标
    rerender(<SubscribeIcon icon={null} url="/feed" fallbackIcon={FALLBACK} />)

    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('.i-mingcute-rss-line')).not.toBeNull()

    vi.stubGlobal('Image', OriginalImage)
  })
})
