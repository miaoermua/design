/**
 * 日记详情左侧导航：历史日记 + 专栏
 *
 * 这一块的结构与命名跟随 Shiro / Kami，不是自创：
 *   - Shiro：`NoteLeftSidebar` → `NoteTimeline` + `NoteTopicInfo`（`NoteTimelineItem`）
 *   - Kami：`NoteTimelineList`（`MemoedItem`）+ `NoteTopic`
 *
 * 端点是 core 的 `GET /notes/list/:id`（`NoteController.getNoteList`），Shiro 调
 * `apiClient.note.proxy.list(noteId)`、Kami 调 `getMiddleList(noteId, 10)`。
 *
 * 这里守三件容易静默坏掉的事：
 *   1. 时间线端点用**雪花 id**定位（不是 nid），且结果**包含当前这篇**；
 *   2. 当前项靠 nid 判定——用 id 判定会在 id 形态不一致时永远命中不了；
 *   3. 侧栏是附加信息：任何一块取数失败都只影响自己，正文不受影响。
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { NoteTimelineItem } from '@/lib/api'
import { pickTopicNotes, TOPIC_NOTES_LIMIT } from '@/features/diaries'

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8')

/** 去掉注释：本仓库注释会引用旧实现，全文断言会把说明当成代码 */
function readCode(path: string): string {
  return read(path)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line))
    .join('\n')
}

function makeItem(over: Partial<NoteTimelineItem> & { id: string; nid: number }): NoteTimelineItem {
  return {
    title: `日记 ${over.id}`,
    slug: null,
    isPublished: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...over,
  }
}

/* ── 时间线端点 ─────────────────────────────────────────────────── */

describe('历史日记时间线：端点与上游同形', () => {
  const repo = read('src/lib/api/repositories/notes.ts')

  it('走 core 的 /notes/list/:id，用雪花 id 定位', () => {
    expect(repo).toContain('getNoteMiddleList')
    expect(repo).toContain('`/notes/list/${encodeURIComponent(id)}`')
    // 端点按雪花 id 查当前日记，不是 nid
    expect(repo).toMatch(/getNoteMiddleList\(\s*id: string/)
  })

  it('repository 只取标题级字段，不碰正文', () => {
    const adapter = read('src/lib/api/adapters/diary.ts')
    const fn = adapter.slice(adapter.indexOf('export function toNoteTimelineItem'))
    expect(fn).toContain('title')
    expect(fn).toContain('nid')
    // 正文 / 附件 / 统计都不进时间线条目
    expect(fn).not.toContain('content')
    expect(fn).not.toContain('toAttachments')
    expect(fn).not.toContain('readCount')
  })

  it('契约字段名与 core 的 NoteTimelineItem 一致', () => {
    const contract = read('src/lib/api/contracts/v2/note.ts')
    const block = contract.slice(contract.indexOf('export interface V2NoteTimelineItem'))
    for (const field of ['id', 'title', 'nid', 'slug', 'is_published', 'created_at']) {
      expect(block, `契约缺少 ${field}`).toContain(field)
    }
  })

  it('mock 覆盖该端点，且排在通用 /notes/:id 之前', () => {
    const handlers = read('src/lib/api/mock/handlers.ts')
    const listAt = handlers.indexOf('/notes/list/')
    const genericAt = handlers.indexOf('/^\\/notes\\/([^/]+)$/')
    expect(listAt).toBeGreaterThan(-1)
    expect(genericAt).toBeGreaterThan(-1)
    // `list` 不是 id：落到通用分支会按 id 查单篇并 404
    expect(listAt).toBeLessThan(genericAt)
  })
})

/* ── 详情页接线 ─────────────────────────────────────────────────── */

describe('详情页：侧栏是附加信息，失败不连累正文', () => {
  const page = readCode('src/app/notes/[nid]/page.tsx')

  it('用雪花 id 取时间线，用 nid 判定当前项', () => {
    expect(page).toContain('getNoteMiddleList(diary.id')
    expect(page).toContain('currentNid={diary.nid}')
  })

  it('两块取数都各自 catch，不让侧栏失败变成整页 500', () => {
    // 时间线与专栏各有一个 .catch(() => [])
    expect(page.match(/\.catch\(\(\) => \[\]\)/g)?.length).toBeGreaterThanOrEqual(2)
  })

  it('侧栏在正文之前（DOM 顺序 = 导航 → 正文）', () => {
    const sidebarAt = page.indexOf('<NoteLeftSidebar')
    const articleAt = page.indexOf('id="diary-content"')
    expect(sidebarAt).toBeGreaterThan(-1)
    expect(articleAt).toBeGreaterThan(sidebarAt)
  })

  it('三列栅格：左导航 / 正文 / 右阅读辅助，容器为此版心预留宽度', () => {
    expect(page).toContain('--rail-note-nav')
    expect(page).toContain('<Container width="note-nav">')
    // 正文落在第二列，阅读辅助落在第三列
    expect(page).toContain('xl:col-start-2 xl:row-start-1')
    expect(page).toContain('xl:col-start-3 xl:row-start-1')
  })
})

/* ── 侧栏组件 ───────────────────────────────────────────────────── */

describe('侧栏组件：两块隔开、当前项可辨', () => {
  const sidebar = readCode('src/features/diaries/components/note-left-sidebar.tsx')

  it('历史日记与专栏之间有分隔', () => {
    expect(sidebar).toContain('rounded-rule-top')
    expect(sidebar).toContain('border-t border-[var(--edge)]')
  })

  it('历史日记列表有可见标题，并与导航建立可访问名称关联', () => {
    expect(sidebar).toContain("t(locale, 'diary.timelineLabel')")
    expect(sidebar).toContain('aria-labelledby="diary-timeline-heading"')
  })

  it('当前项用 aria-current 标出，不只靠颜色', () => {
    expect(sidebar).toContain("aria-current={active ? 'page' : undefined}")
  })

  it('只在 ≥xl 渲染，窄屏把版心留给正文', () => {
    expect(sidebar).toContain('hidden')
    expect(sidebar).toContain('xl:block')
  })

  it('标题单行截断：左轨只有 13rem，长标题会把整列撑成文字墙', () => {
    expect(sidebar).toContain('truncate')
  })

  it('打印时隐藏', () => {
    expect(sidebar).toContain('data-hide-print')
  })
})

/* ── 同专栏的其他日记 ───────────────────────────────────────────── */

describe('pickTopicNotes：剔除当前篇后截断（Shiro 的 filteredNotes）', () => {
  it('剔除当前这篇', () => {
    const notes = [
      makeItem({ id: 'a', nid: 1 }),
      makeItem({ id: 'current', nid: 2 }),
      makeItem({ id: 'b', nid: 3 }),
    ]
    expect(pickTopicNotes(notes, 'current').map((item) => item.id)).toEqual(['a', 'b'])
  })

  it('截断到上限', () => {
    const notes = Array.from({ length: 12 }, (_, index) =>
      makeItem({ id: `n${index}`, nid: index + 1 }),
    )
    expect(pickTopicNotes(notes, 'current')).toHaveLength(TOPIC_NOTES_LIMIT)
  })

  it('当前篇不在列表里时不会少一条', () => {
    const notes = Array.from({ length: 8 }, (_, index) =>
      makeItem({ id: `n${index}`, nid: index + 1 }),
    )
    expect(pickTopicNotes(notes, 'current')).toHaveLength(TOPIC_NOTES_LIMIT)
  })

  it('空列表返回空数组', () => {
    expect(pickTopicNotes([], 'current')).toEqual([])
  })
})
