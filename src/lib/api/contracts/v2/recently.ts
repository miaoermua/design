import type { EntityId, IsoDateString } from './common'

/** 关联内容摘要；目标已删除时为 null */
export interface V2RecentlyRef {
  id: EntityId
  type: 'post' | 'note' | 'page' | 'recently'
  title?: string | null
  /** 站内根相对路径；缺分类的文章没有 */
  url?: string | null
}

/** GET /api/v2/recently、GET /api/v2/recently/:id — 思考（core 里叫 recently / shorthand） */
export interface V2Recently {
  id: EntityId
  content: string
  type?: 'text' | 'link'
  ref_type?: string | null
  ref_id?: EntityId | null
  ref?: V2RecentlyRef | null
  comments_index?: number
  allow_comment?: boolean
  up?: number
  down?: number
  created_at: IsoDateString
  modified_at?: IsoDateString | null
  enrichments?: unknown
}

/** 游标分页：没有 pagination，也没有总数 */
export interface V2RecentlyList {
  data: V2Recently[]
}

/** 1 = 记上，-1 = 取消（同一 IP 第二次提交同一态度） */
export interface V2RecentlyAttitude {
  code?: number
}
