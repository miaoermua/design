import Link from 'next/link'
import type { NoteTimelineItem } from '@/lib/api'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { noteListPath, notePath } from '@/lib/routes'
import { cn } from '@/lib/utils/cn'

/**
 * 日记详情左侧的时间线导航。
 *
 * 结构与命名跟随 Shiro / Kami，不是自创：
 *   - Shiro：`NoteLeftSidebar` → `NoteTimeline` + `NoteTopicInfo`（`NoteTimelineItem`）
 *   - Kami：`NoteTimelineList`（`MemoedItem`）+ `NoteTopic` / `InnerTopicDetail`
 *
 * 两块之间用分隔线隔开（两者都是「Divider + 小标题」）：
 *   1. **历史日记**：`GET /notes/list/:id`（core `NoteController.getNoteList`），
 *      当前日记的「上下各 n/2 篇」。core 的返回**包含当前这篇**，因此这里能
 *      标出当前项——不需要另外把当前日记塞进列表。
 *   2. **专栏**：当前日记所属的专栏（`diary.topic`），指向时间线的专栏筛选
 *      `/notes/list?topic=<id>`；下面是**同专栏的其他日记**（`GET /notes/topics/:id`
 *      取一页后剔除当前篇）。
 *
 * 只在 ≥xl 渲染（Shiro 的 `OnlyDesktop` / Kami 的 `useDetectIsNarrowThanLaptop`
 * 同样只在桌面显示）：窄屏上正文已经是主要阅读区，再塞一列导航会把纸面挤窄。
 */
interface NoteLeftSidebarProps {
  /** 当前日记的 nid：用来在时间线里认出「当前项」 */
  currentNid: number
  timeline: NoteTimelineItem[]
  /** 当前日记所属专栏；null = 没有专栏，整块不渲染 */
  topic: { id: string; name: string } | null
  /** 同专栏的其他日记（已剔除当前篇） */
  topicNotes: NoteTimelineItem[]
}

export async function NoteLeftSidebar({
  currentNid,
  timeline,
  topic,
  topicNotes,
}: NoteLeftSidebarProps) {
  const locale = await getLocale()

  // 两块都空就什么都不渲染：留一个空容器会在版面上占掉一列留白
  if (timeline.length === 0 && !topic) return null

  return (
    <aside
      aria-label={t(locale, 'diary.sidebarLabel')}
      data-hide-print
      className="hidden min-w-0 xl:col-start-1 xl:row-start-1 xl:block"
    >
      <div className="xl:sticky xl:top-28">
        {timeline.length > 0 ? (
          <section aria-labelledby="diary-timeline-heading">
            <h2 id="diary-timeline-heading" className="meta mb-2">
              {t(locale, 'diary.timelineLabel')}
            </h2>
            <nav aria-labelledby="diary-timeline-heading">
              <ul className="space-y-1">
                {timeline.map((item) => (
                  <NoteTimelineItemRow
                    key={item.id}
                    nid={item.nid}
                    title={item.title}
                    active={item.nid === currentNid}
                  />
                ))}
              </ul>
            </nav>
          </section>
        ) : null}

        {topic ? (
          <div className={cn(timeline.length > 0 && 'rounded-rule-top mt-6 border-t border-[var(--edge)] pt-5')}>
            <p className="meta">{t(locale, 'diary.articleInTopic')}</p>
            <Link
              href={noteListPath(topic.id)}
              className="text-small mt-1 block truncate text-[var(--text-heading)] transition-colors duration-[var(--duration-fast)] hover:text-[var(--accent-strong)]"
            >
              {topic.name}
            </Link>

            {topicNotes.length > 0 ? (
              <>
                <p className="meta mt-6">{t(locale, 'diary.topicOtherNotes')}</p>
                <ul className="mt-1 space-y-1">
                  {topicNotes.map((item) => (
                    <NoteTimelineItemRow
                      key={item.id}
                      nid={item.nid}
                      title={item.title}
                      active={false}
                    />
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </aside>
  )
}

/**
 * 时间线里的一条。
 *
 * 与 Shiro / Kami 同一套语义：当前项前面带一枚指示图标并提亮，其余条目压低
 * 透明度（Shiro 的 `opacity-50` + active `opacity-100`，Kami 同）。标题单行截断——
 * 左栏只有 13rem，长标题换行会把整列撑成一段文字墙。
 */
function NoteTimelineItemRow({
  nid,
  title,
  active,
}: {
  nid: number
  title: string
  active: boolean
}) {
  return (
    <li className="flex items-center gap-2">
      {/*
        当前项的指示：占位宽度固定，非当前项用同样宽度的空位补齐，
        否则列表会随着「有没有当前项」整体左右跳。
      */}
      <span aria-hidden="true" className="flex size-3 shrink-0 items-center justify-center">
        {active ? (
          <span className="size-1.5 rounded-full bg-[var(--accent-soft)]" />
        ) : null}
      </span>
      <Link
        href={notePath(nid)}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'text-small min-w-0 flex-1 truncate transition-colors duration-[var(--duration-fast)]',
          active
            ? 'text-[var(--text-heading)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--accent-strong)]',
        )}
      >
        {title}
      </Link>
    </li>
  )
}

/** 同专栏其他日记的条数上限（Shiro 取 6 条后剔除当前篇再取前 5） */
export const TOPIC_NOTES_LIMIT = 5

/** 剔除当前篇并截断：与 Shiro 的 `filteredNotes` 同一套处理 */
export function pickTopicNotes(
  notes: readonly NoteTimelineItem[],
  currentNoteId: string,
  limit = TOPIC_NOTES_LIMIT,
): NoteTimelineItem[] {
  return notes.filter((item) => item.id !== currentNoteId).slice(0, limit)
}
