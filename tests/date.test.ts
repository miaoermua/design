import { describe, expect, it } from 'vitest'
import { daysBetween, formatRelativeTime, isOlderThanDays } from '@/lib/utils/date'

/**
 * 过时横幅的日期工具测试
 *
 * 关键边界：60 天阈值（61 天显示、59 天不显示）。
 * 所有计算在站点时区下进行，使用 UTC 归一化避免 DST/时区导致的 ±1 天误差。
 */

const TIMEZONE = 'Asia/Shanghai'
/** 固定的「当前时间」用于确定性测试：2026-12-08 */
const NOW = new Date('2026-12-08T12:00:00+08:00')

describe('daysBetween：日历天数差（不含端点当天）', () => {
  it('同一天差 0', () => {
    expect(daysBetween('2026-12-08T00:00:00+08:00', '2026-12-08T23:59:59+08:00', TIMEZONE)).toBe(0)
  })

  it('相邻天差 1', () => {
    expect(daysBetween('2026-12-07T00:00:00+08:00', '2026-12-08T00:00:00+08:00', TIMEZONE)).toBe(1)
  })

  it('跨月计算', () => {
    // 2026-11-01 到 2026-12-08 = 37 天
    expect(daysBetween('2026-11-01T00:00:00+08:00', '2026-12-08T00:00:00+08:00', TIMEZONE)).toBe(37)
  })

  it('跨年计算', () => {
    expect(daysBetween('2025-12-08T00:00:00+08:00', '2026-12-08T00:00:00+08:00', TIMEZONE)).toBe(
      365,
    )
  })
})

describe('isOlderThanDays：是否超过 N 天', () => {
  it('恰好 60 天 → false（不超过）', () => {
    // 2026-10-09 到 2026-12-08 = 60 天
    expect(isOlderThanDays('2026-10-09T00:00:00+08:00', 60, TIMEZONE, NOW)).toBe(false)
  })

  it('61 天 → true（超过）', () => {
    // 2026-10-08 到 2026-12-08 = 61 天
    expect(isOlderThanDays('2026-10-08T00:00:00+08:00', 60, TIMEZONE, NOW)).toBe(true)
  })

  it('59 天 → false', () => {
    // 2026-10-10 到 2026-12-08 = 59 天
    expect(isOlderThanDays('2026-10-10T00:00:00+08:00', 60, TIMEZONE, NOW)).toBe(false)
  })

  it('无 modifiedAt 时回退到 publishedAt（同值）', () => {
    expect(isOlderThanDays('2026-10-08T00:00:00+08:00', 60, TIMEZONE, NOW)).toBe(true)
  })

  it('自定义阈值：30 天', () => {
    expect(isOlderThanDays('2026-11-07T00:00:00+08:00', 30, TIMEZONE, NOW)).toBe(true)
    expect(isOlderThanDays('2026-11-08T00:00:00+08:00', 30, TIMEZONE, NOW)).toBe(false)
  })
})

describe('formatRelativeTime：相对时间文案', () => {
  it('今天', () => {
    expect(formatRelativeTime('2026-12-08T00:00:00+08:00', TIMEZONE, 'zh-CN', NOW)).toBe('今天')
  })

  it('昨天', () => {
    expect(formatRelativeTime('2026-12-07T00:00:00+08:00', TIMEZONE, 'zh-CN', NOW)).toBe('昨天')
  })

  it('天级：5 天前（< 7 天，天分支）', () => {
    expect(formatRelativeTime('2026-12-03T00:00:00+08:00', TIMEZONE, 'zh-CN', NOW)).toBe('5 天前')
  })

  it('周级：1 周前（7-13 天）', () => {
    expect(formatRelativeTime('2026-12-01T00:00:00+08:00', TIMEZONE, 'zh-CN', NOW)).toBe('1 周前')
  })

  it('月级：2 个月前（60 天左右）', () => {
    expect(formatRelativeTime('2026-10-09T00:00:00+08:00', TIMEZONE, 'zh-CN', NOW)).toBe('2 个月前')
  })

  it('年级：1 年前（365+ 天）', () => {
    expect(formatRelativeTime('2025-12-08T00:00:00+08:00', TIMEZONE, 'zh-CN', NOW)).toBe('1 年前')
  })

  it('未来日期 → 刚刚', () => {
    expect(formatRelativeTime('2026-12-09T00:00:00+08:00', TIMEZONE, 'zh-CN', NOW)).toBe('刚刚')
  })

  it('英文文案（en）', () => {
    expect(formatRelativeTime('2025-12-08T00:00:00+08:00', TIMEZONE, 'en', NOW)).toBe(
      '1 year(s) ago',
    )
    expect(formatRelativeTime('2026-12-07T00:00:00+08:00', TIMEZONE, 'en', NOW)).toBe('yesterday')
  })
})
