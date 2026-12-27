import { requestV2 } from '../client/http'
import type { V2TopicRow } from '../contracts/v2/topic'
import { unwrapListBody } from '../adapters/common'

const TAG = ['topics']

/** 顶栏选择器只消费 id / name / slug；专栏页头另用 description / introduce / icon */
export interface Topic {
  id: string
  name: string
  slug: string
  /** 短简介（对应后台「简介」） */
  description: string | null
  /** 长介绍（对应后台「详细描述」） */
  introduce: string | null
  /** 图标 URL */
  icon: string | null
}

function toTopic(row: V2TopicRow): Topic {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description ?? null,
    introduce: row.introduce ?? null,
    icon: row.icon ?? null,
  }
}

/** GET /topics/all —— 专栏没有分页接口，这个接口一次返回全部 */
export async function listTopics(): Promise<Topic[]> {
  const body = await requestV2<unknown>('/topics/all', {
    revalidate: 300,
    tags: TAG,
  })
  return unwrapListBody<V2TopicRow>(body, '/topics/all').map(toTopic)
}

/** 按 id 找专栏；找不到返回 null（页面转 404，不做兜底标题） */
export async function getTopicById(id: string): Promise<Topic | null> {
  const topics = await listTopics()
  return topics.find((topic) => topic.id === id) ?? null
}

/** 按 slug 找专栏；找不到返回 null。
 *
 * 专栏 URL 使用 slug（`/notes/series/:slug`），进入专栏页前先按 slug
 * 反查 topic id，再按 id 取该专栏下的日记。
 */
export async function getTopicBySlug(slug: string): Promise<Topic | null> {
  const topics = await listTopics()
  return topics.find((topic) => topic.slug === slug) ?? null
}
