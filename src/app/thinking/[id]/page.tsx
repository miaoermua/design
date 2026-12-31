import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Container } from '@/components/ui/container'
import { iconClass } from '@/components/ui/icons'
import { IndexPageHeader } from '@/components/ui/index-grid'
import { isFeatureEnabled } from '@/core/registry/features'
import { requireFeature } from '@/core/registry/guard'
import { CommentsSection } from '@/features/comments'
import { ThinkingItem } from '@/features/thinking'
import { getSiteTimezone, getThinking, isNotFound, type Thinking } from '@/lib/api'
import { t } from '@/lib/i18n/dictionary'
import { getLocale } from '@/lib/i18n/server'
import { THINKING_PATH, thinkingPath } from '@/lib/routes'
import { excerpt } from '@/lib/utils/text'

interface ThinkingDetailProps {
  params: Promise<{ id: string }>
}

/** 不存在就地 404；其余错误照常冒泡 */
async function loadThinking(id: string): Promise<Thinking> {
  if (!/^\d{1,20}$/.test(id)) notFound()
  try {
    return await getThinking(id)
  } catch (error) {
    if (isNotFound(error)) notFound()
    throw error
  }
}

export async function generateMetadata({ params }: ThinkingDetailProps): Promise<Metadata> {
  const { id } = await params
  const [thinking, locale] = await Promise.all([loadThinking(id), getLocale()])
  return {
    title: excerpt(thinking.content, 24) || t(locale, 'thinking.title'),
    description: excerpt(thinking.content, 120) || undefined,
    alternates: { canonical: thinkingPath(thinking.id) },
  }
}

/**
 * 单条思考。
 *
 * 平时在列表里原地展开评论就够了；这一页服务三种情况：core 的评论通知邮件、分享出去的
 * 链接，以及脚本不可用时从列表点进来看评论。
 */
export default async function ThinkingDetailPage({ params }: ThinkingDetailProps) {
  requireFeature('thinking')

  const { id } = await params
  const [thinking, locale] = await Promise.all([loadThinking(id), getLocale()])

  return (
    <Container width="list" className="thinking-shell">
      <IndexPageHeader
        title={t(locale, 'thinking.heading')}
        meta={
          <Link href={THINKING_PATH} className="meta link-quiet inline-flex items-center gap-1">
            <i aria-hidden="true" className={iconClass('previous', 'size-[0.95em]')} />
            {t(locale, 'thinking.backAll')}
          </Link>
        }
      />
      <ThinkingItem
        thinking={thinking}
        timeZone={getSiteTimezone()}
        likeEnabled={isFeatureEnabled('interactions')}
        comments={null}
      />
      {thinking.allowComment ? <CommentsSection refId={thinking.id} /> : null}
    </Container>
  )
}
