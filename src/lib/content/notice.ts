/**
 * 提示类内容（Callout / Banner / GitHub Alerts）：类型表 + HTML 产出
 *
 * 三种形态共用一套「类型 → 语气」的语义，但渲染结构不同：
 *
 *   - callout：带标题的方块（`::: info`）
 *   - banner：通栏横幅，无标题（`::: banner{info}`）
 *   - alert：GitHub 的 `> [!NOTE]`，结构复用 callout，只是类型来源不同
 *
 * 类型分两层：
 *   - `CALLOUT_TYPES` 是作者能写的；未在表内的 `::: xxx` 一律不认，原文照常输出
 *   - `NoticeType` 是渲染层认识的并集，多出的 tip / important / caution 只由
 *     GitHub Alerts 产生，避免把「`::: tip`」这类语法私自扩大
 *
 * 这里只拼字符串，最终仍然要过 `./sanitize`；`type` 与 `title` 都来自受控枚举或转义文本，
 * 不参与任何属性透传。
 */

import { DEFAULT_LOCALE, type Locale } from '@/lib/i18n/config'
import { t, type MessageKey } from '@/lib/i18n/dictionary'
import { escapeText } from './escape'

/** 作者可写的提示类型（`::: info` …） */
export const CALLOUT_TYPES = ['info', 'warning', 'error', 'danger', 'success', 'note'] as const

export type CalloutType = (typeof CALLOUT_TYPES)[number]

/** 渲染层支持的并集：GitHub Alerts 额外带来 tip / important / caution */
export type NoticeType = CalloutType | 'tip' | 'important' | 'caution'

/** 三种渲染形态 */
export type NoticeKind = 'callout' | 'banner' | 'alert'

/**
 * 标题文案。
 *
 * Callout 与 GitHub Alerts 共用同一张表：同一篇正文里不该出现两种语言、
 * 两套叫法的同类提示，类型区分靠标签 + 色调，而不是靠「谁抄谁的英文」。
 * 这里只存字典键，实际文案按渲染时的界面语言取。
 */
const NOTICE_LABELS: Record<NoticeType, MessageKey> = {
  note: 'notice.note',
  tip: 'notice.tip',
  info: 'notice.info',
  important: 'notice.important',
  success: 'notice.success',
  warning: 'notice.warning',
  caution: 'notice.caution',
  error: 'notice.error',
  danger: 'notice.danger',
}

export function isCalloutType(value: string): value is CalloutType {
  return (CALLOUT_TYPES as readonly string[]).includes(value)
}

export function noticeLabel(type: NoticeType, locale: Locale = DEFAULT_LOCALE): string {
  return t(locale, NOTICE_LABELS[type])
}

/**
 * 拼出提示容器的 HTML。
 *
 * `title` 允许作者覆盖默认标签（`::: warning 备份已过期`）；
 * 空标题回落到类型标签，因此不会出现「有框无题」的信息缺口。
 */
export function renderNoticeHtml(
  kind: NoticeKind,
  type: NoticeType,
  title: string,
  body: string,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const label = title.trim() || noticeLabel(type, locale)

  if (kind === 'banner') {
    return [
      `<aside class="md-banner md-banner--${type}">`,
      `<i class="md-banner__icon i-mingcute-${ALERT_ICON[type]}" aria-hidden="true"></i>`,
      `<div class="md-banner__body">${body}</div>`,
      '</aside>',
    ].join('')
  }

  if (kind === 'alert') {
    // GitHub Alerts 走 Shiro 的 blockquote 形态：左侧色条 + 图标标题 + 正文。
    // 与 callout 分开 DOM，避免「改 alert 外观误伤 ::: 提示块」。
    // note 归到 info 语气：Shiro 的 NOTE 就是蓝色信息条。
    const alertType = type === 'note' ? 'info' : type
    return [
      `<blockquote class="md-alert md-alert--${alertType}">`,
      `<span class="md-alert__title"><i class="md-alert__icon i-mingcute-${ALERT_ICON[type]}" aria-hidden="true"></i>${escapeText(label)}</span>`,
      `<div class="md-alert__body">${body}</div>`,
      '</blockquote>',
    ].join('')
  }

  return [
    `<div class="md-callout md-callout--${type}">`,
    `<p class="md-callout__title">${escapeText(label)}</p>`,
    `<div class="md-callout__body">${body}</div>`,
    '</div>',
  ].join('')
}

/**
 * 类型 → MingCute 图标。图标集构建时摇树，这里只出现下列 9 个名字。
 * 与 Shiro 的 typedIconMap 语义对齐：info/tip 用信息图标，important/warning/caution/error 用警示图标。
 */
const ALERT_ICON: Record<NoticeType, string> = {
  note: 'information-line',
  info: 'information-line',
  tip: 'bulb-line',
  success: 'check-circle-line',
  important: 'alert-diamond-line',
  warning: 'warning-line',
  caution: 'alert-octagon-line',
  error: 'close-circle-line',
  danger: 'close-circle-line',
}

/** 原生折叠块（`::: details 概要`）：结构与 `<details>` 完全一致，只是由 Markdown 产出 */
export function renderDetailsHtml(
  summary: string,
  body: string,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const label = escapeText(summary.trim() || t(locale, 'notice.details'))
  return [
    '<details class="md-details">',
    `<summary class="md-details__summary">${label}</summary>`,
    `<div class="md-details__body">${body}</div>`,
    '</details>',
  ].join('')
}
