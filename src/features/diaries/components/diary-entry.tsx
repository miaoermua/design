import Link from 'next/link'
import type { Diary } from '@/lib/api'
import { iconClass } from '@/components/ui/icons'
import { CoverImage } from '@/components/ui/cover-image'
import { firstImageSource } from '@/lib/content/inline-media'
import { t, tf } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { notePath } from '@/lib/routes'
import { cn } from '@/lib/utils/cn'
import { formatTime } from '@/lib/utils/date'
import { excerpt } from '@/lib/utils/text'

/** 摘要字数：中文在 `--text-body` 下约 3 行，配合下面的 line-clamp 兜底 */
const EXCERPT_LENGTH = 140

/**
 * 条目栅格：有照片时分「文字列 + 照片列」，没有照片时文字铺满。
 *
 * ≥lg 照片列与左侧日期轨同宽（`--rail-home`）。没有照片（或地址失效）的条目不留空列：
 * 文字直接铺到版心右缘，与年份线、照片右缘、翻页条同一条线。
 */
export const ENTRY_GRID = 'grid gap-x-4 gap-y-3 sm:gap-x-6'
export const ENTRY_GRID_COVER =
  'grid-cols-[minmax(0,1fr)_5rem] sm:grid-cols-[minmax(0,1fr)_9rem] lg:grid-cols-[minmax(0,1fr)_var(--rail-home)] lg:grid-rows-[auto_1fr] lg:gap-x-[var(--gap-rail)] has-[[data-cover-failed]]:grid-cols-1!'

interface DiaryEntryProps {
  diary: Diary
  timeZone: string
}

/** 列表里的代表图：地址 + 可能已知的原始尺寸 */
interface Cover {
  src: string
  width?: number
  height?: number
}

/**
 * 选一张代表图。
 *
 * 顺序：正文第一张有效图 → 第一张图片型附件。两个来源都只看**源码**，
 * 不跑 Markdown 渲染——列表页不该为了一张图付出 Shiki / KaTeX 的开销。
 *
 * 去重不是额外一步，而是「先取正文图」这个顺序的副产品：正文里已经有的图
 * 不会再从附件里挑一次（core 的 `images` 本来就是从正文抽出来的全集）。
 * 命中附件时顺手取回它带的宽高，图片加载前就能占好位。
 */
function pickCover(diary: Diary): Cover | null {
  const bodySrc = firstImageSource(diary.content)
  if (bodySrc) {
    const attachment = diary.images.find((image) => image.src === bodySrc)
    return { src: bodySrc, width: attachment?.width, height: attachment?.height }
  }

  // 视频附件不进列表：没有封面图可用，塞一个 <video> 会把索引页变成播放器
  const first = diary.images.find((image) => image.kind !== 'video')
  return first ? { src: first.src, width: first.width, height: first.height } : null
}

/**
 * 日记列表条目（**摘要**，不是正文）
 *
 * 这一版之前，列表把每条日记的完整 Markdown 渲染进来：实测一页 10 条里有
 * 一条 711 张图，整页 48 屏、DOM 里 804 个 `<img>`。列表页的职责是「让人快速
 * 判断这条要不要读」，不是让人在索引页里读完正文。
 *
 * 因此这里只做三件事：**纯文本摘要** + **一张代表图** + **一个进入详情的入口**。
 * 完整正文、代码高亮、公式与全部附件仍然在 `/diaries/:id`——那里才是阅读的地方。
 *
 * 摘要用 `excerpt()`（与首页 `DiaryCard` 同一个工具），不在组件里另写一套截断
 * 逻辑：两处对同一份数据给出不同文本，才是真正难维护的状态。
 *
 * 排版：日期由上层分组落在左轨；条目自上而下是「标题 → 摘要 → 元信息」，与博文列表
 * 同一个阅读顺序，照片在右侧自成一列。与博文列表的区别是内容本身：日记给三行正文
 * 预览、照片与当日状态，不出现分类和标签。
 */
export async function DiaryEntry({ diary, timeZone }: DiaryEntryProps) {
  const locale = await getLocale()
  const chips = [diary.mood, diary.weather, diary.location, diary.topic?.name].filter(
    (chip): chip is string => Boolean(chip),
  )

  // 受密码保护时后端返回空正文；这里再显式挡一次，避免将来漏掉后从摘要泄出内容
  const readable = !diary.hasPassword
  const preview = readable ? excerpt(diary.content, EXCERPT_LENGTH) : ''
  const cover = readable ? pickCover(diary) : null

  return (
    <article className={cn('diary-entry', ENTRY_GRID, cover && ENTRY_GRID_COVER)}>
      <div className="min-w-0">
        <h3 className="text-rowtitle font-sans text-[var(--text-heading)]">
          <Link href={notePath(diary.nid)} className="diary-entry__title-link link-quiet">
            {diary.title}
          </Link>
        </h3>

        {diary.hasPassword ? (
          <p className="text-body mt-3 text-[var(--text-secondary)]">
            {t(locale, 'diary.protected')}
            <Link
              href={notePath(diary.nid)}
              className="link-quiet underline decoration-[var(--accent-soft)] decoration-1 underline-offset-[0.25em]"
            >
              {t(locale, 'diary.unlock')}
            </Link>
          </p>
        ) : preview ? (
          /*
           * 纯文本，不是渲染后的 HTML：`line-clamp` 只负责「不同字号下都收在
           * 3 行」，真正的长度上限由 `EXCERPT_LENGTH` 决定。只靠 CSS 裁切
           * 会让完整正文仍然进 DOM——那正是要避免的。
           */
          <p
            data-diary-excerpt="true"
            className="text-body mt-3 line-clamp-3 text-[var(--text-secondary)]"
          >
            {preview}
          </p>
        ) : null}
      </div>

      {cover ? (
        <figure className="self-start has-[[data-cover-failed]]:hidden lg:row-span-2">
          <CoverImage
            src={cover.src}
            alt={tf(locale, 'diary.coverAlt', { title: diary.title })}
            width={cover.width}
            height={cover.height}
            className="aspect-[4/3] w-full rounded-[var(--radius-sm)]"
            // 照片是装饰性预览：地址失效就整列让空，不留一个灰框
            fallback={<span data-cover-failed="true" />}
          />
        </figure>
      ) : null}

      {/*
        元信息行：时刻 → 心情/天气/地点/专栏 → 书签 → 阅读数。
        日期已由左轨（当天分组）给出，这里只留时刻。<lg 横跨文字与照片两列，
        免得被照片挤成两行。
      */}
      <div className="meta col-span-full flex flex-wrap items-baseline gap-y-1 lg:col-span-1 lg:col-start-1">
        <time dateTime={diary.publishedAt}>{formatTime(diary.publishedAt, timeZone)}</time>
        {chips.length > 0 ? <span className="meta-sep">{chips.join(' · ')}</span> : null}
        {diary.bookmark ? (
          <span className="meta-sep inline-flex items-center gap-1">
            <i className={iconClass('bookmark', 'size-[0.9em]')} aria-hidden="true" />
            {t(locale, 'diary.bookmark')}
          </span>
        ) : null}
        {diary.readCount !== null ? (
          <span className="meta-sep inline-flex items-center gap-1">
            <i className={iconClass('read', 'size-[0.9em]')} aria-hidden="true" />
            {tf(locale, 'meta.readCount', { count: diary.readCount.toLocaleString(locale) })}
          </span>
        ) : null}
      </div>
    </article>
  )
}
