/**
 * 日期格式化（统一在站点时区，避免服务端/客户端时区不一致导致的 hydration 差异）
 */

export interface DateParts {
  year: string
  month: string
  day: string
}

export function getDateParts(iso: string, timeZone: string): DateParts {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const [year = '', month = '', day = ''] = formatter.format(new Date(iso)).split('-')
  return { year, month, day }
}

/** 2026 年 11 月 2 日 */
export function formatDate(iso: string, timeZone: string): string {
  const { year, month, day } = getDateParts(iso, timeZone)
  return `${year} 年 ${Number(month)} 月 ${Number(day)} 日`
}

/** 11 月 2 日 */
export function formatMonthDay(iso: string, timeZone: string): string {
  const { month, day } = getDateParts(iso, timeZone)
  return `${Number(month)} 月 ${Number(day)} 日`
}

/** 2026.11.02 —— 用于编辑式元信息 */
export function formatCompact(iso: string, timeZone: string): string {
  const { year, month, day } = getDateParts(iso, timeZone)
  return `${year}.${month}.${day}`
}

export function formatYear(iso: string, timeZone: string): string {
  return getDateParts(iso, timeZone).year
}

/** 2026-11-02（用于 <time datetime>） */
export function toDateTimeAttr(iso: string, timeZone: string): string {
  const { year, month, day } = getDateParts(iso, timeZone)
  return `${year}-${month}-${day}`
}

/** weekday: 周一 */
export function formatWeekday(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('zh-CN', { timeZone, weekday: 'short' }).format(new Date(iso))
}

/**
 * ISO 8601 周次（1–53），按站点时区的那一天计算。
 *
 * 为什么自己算而不是用 `Intl` 的 `week` 字段：`Intl.DateTimeFormat` 的
 * `week: 'numeric'` 目前仍是**提案阶段**，Node 与浏览器支持不一致；
 * 自己按 ISO 规则算（周一为一周之首，含当年第一个周四的那周为第 1 周）
 * 才是稳定行为。
 *
 * 先用 `getDateParts` 取站点时区下的年月日，再在 UTC 上做纯日期运算：
 * 这样跨时区边界不会把同一篇日记算到相邻的一周。
 */
export function formatWeekOfYear(iso: string, timeZone: string): number {
  const { year, month, day } = getDateParts(iso, timeZone)
  const y = Number(year)
  const m = Number(month)
  const d = Number(day)
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return Number.NaN

  const date = new Date(Date.UTC(y, m - 1, d))
  // ISO：周一 = 0 … 周日 = 6
  const weekday = (date.getUTCDay() + 6) % 7
  // 挪到本周四：ISO 的「年」由周四所在年份决定
  date.setUTCDate(date.getUTCDate() - weekday + 3)

  const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4))
  const firstWeekday = (firstThursday.getUTCDay() + 6) % 7
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstWeekday + 3)

  return 1 + Math.round((date.getTime() - firstThursday.getTime()) / (7 * 86_400_000))
}

export function isSameDay(a: string, b: string, timeZone: string): boolean {
  return toDateTimeAttr(a, timeZone) === toDateTimeAttr(b, timeZone)
}

/** 18:42（站点时区） */
export function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))
}

/** 11 月 —— 归档与日记的时间轴标题 */
export function formatMonthLabel(iso: string, timeZone: string): string {
  const { month } = getDateParts(iso, timeZone)
  return `${Number(month)} 月`
}
