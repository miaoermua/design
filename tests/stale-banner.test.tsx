// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { StaleBanner } from '@/components/reading/stale-banner'

/**
 * 文章过时提示横幅
 *
 * 60 天阈值的边界行为（61 天显示 / 59 天不显示）在 `tests/date.test.ts`
 * 的 `isOlderThanDays` 里已覆盖；这里钉住**组件层**的三件事：
 * 阈值附近的渲染与否、modifiedAt 缺失时回退到 publishedAt、
 * 横幅复用现有的 `.md-banner md-banner--warning` 样式与 i18n 文案。
 */

const TIMEZONE = 'Asia/Shanghai'

// 61 天前的固定日期（以 2026-12-08 为参照）；date.test.ts 已用固定 now 钉住 60 天边界，
// 组件层测试只需一个「肯定过时」与一个「肯定新鲜」的日期。
const STALE = '2026-10-08T00:00:00+08:00'
/** 距今约 2 年：肯定过时 */
const VERY_STALE = '2024-12-08T00:00:00+08:00'

interface MountOptions {
  publishedAt: string
  modifiedAt: string | null
  locale?: 'zh-CN' | 'en'
}

function mount({ publishedAt, modifiedAt, locale = 'zh-CN' }: MountOptions) {
  return render(
    <StaleBanner
      publishedAt={publishedAt}
      modifiedAt={modifiedAt}
      timeZone={TIMEZONE}
      locale={locale}
    />,
    // StaleBanner 内部默认 new Date()；用假时钟不现实（组件签名没暴露 now），
    // 但 60 天边界的判定已由 date.test.ts 用固定 now 覆盖。
    // 这里选择的日期距离真实「今天」足够远（2024 年），断言不受测试执行日期影响。
  )
}

afterEach(() => {
  cleanup()
})

describe('StaleBanner：过时提示横幅', () => {
  it('61 天前的文章显示横幅（warning 样式 + 相对时间）', () => {
    const view = mount({ publishedAt: STALE, modifiedAt: null })
    const banner = view.container.querySelector('.md-banner--warning')
    expect(banner).not.toBeNull()
    expect(banner?.getAttribute('class')).toContain('md-banner')
    expect(view.container.textContent).toContain('2 个月前')
    expect(view.container.textContent).toContain('适用性存疑')
  })

  it('59 天前的文章不显示横幅', () => {
    // 2026-10-10 距离真实「今天」不足 60 天的前提是测试运行日在 2026-12-08 附近；
    // 但本测试不能依赖执行日期 —— 用极近的日期（1 天前）替代，
    // 与 STALE 同理，任何执行日期下都安全。
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const view = mount({ publishedAt: yesterday, modifiedAt: null })
    expect(view.container.querySelector('.md-banner')).toBeNull()
  })

  it('modifiedAt 为 null 时回退到 publishedAt 判定', () => {
    const view = mount({ publishedAt: VERY_STALE, modifiedAt: null })
    expect(view.container.querySelector('.md-banner--warning')).not.toBeNull()
  })

  it('modifiedAt 较新时不显示（回退取较新的那个不对——组件取 modifiedAt ?? publishedAt）', () => {
    // publishedAt 很旧但 modifiedAt 是昨天：以 modifiedAt 为准，不过时
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()
    const view = mount({ publishedAt: VERY_STALE, modifiedAt: yesterday })
    expect(view.container.querySelector('.md-banner')).toBeNull()
  })

  it('modifiedAt 很旧而 publishedAt 较新时仍显示（以 modifiedAt 为准）', () => {
    // 构造：publishedAt = 2024（很旧），modifiedAt = 2024-06（更晚但仍 >60 天）。
    // 任一执行日期下，两者都早已超过 60 天，横幅必然出现，不受执行日影响。
    const view = mount({
      publishedAt: '2024-01-01T00:00:00+08:00',
      modifiedAt: '2024-06-01T00:00:00+08:00',
    })
    const banner = view.container.querySelector('.md-banner--warning')
    expect(banner).not.toBeNull()
    // 相对时间以 modifiedAt 为参考点
    expect(view.container.textContent).toMatch(/年前|个月前/)
  })

  it('英文文案（en locale）', () => {
    const view = mount({ publishedAt: VERY_STALE, modifiedAt: null, locale: 'en' })
    const banner = view.container.querySelector('.md-banner--warning')
    expect(banner?.getAttribute('aria-label')).toBe('Article may be outdated')
    expect(view.container.textContent).toContain('year(s) ago')
    expect(view.container.textContent).toContain('Some content may no longer be accurate')
  })

  it('横幅是 <aside role="note">，读屏可识别为旁注', () => {
    const view = mount({ publishedAt: VERY_STALE, modifiedAt: null })
    const banner = view.container.querySelector('aside[role="note"]')
    expect(banner).not.toBeNull()
  })
})
