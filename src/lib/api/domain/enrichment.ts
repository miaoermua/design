/**
 * 链接卡片数据（mx core `enrichment` 模块）
 *
 * 名字直接取上游：core 的模块叫 `enrichment`，类型叫 `EnrichmentResult`，
 * 详情响应里把整张表挂在正文对象根上（v12 形态）或 `meta.enrichments`（v13+ 形态），
 * **键是文档里那条 URL 的原文**。这里只声明卡片消费的字段——`id` / `captureImage`
 * / `links` / `raw` / `fetchedAt` 用不上就不声明，多传的字段在结构类型下仍然合法。
 *
 * 放在数据层（`domain/`）而不是渲染层，是因为它是**上游数据**的形状，
 * 渲染器只是它的消费者之一（将来相册、recently 列表也会读同一份）。
 */

export interface EnrichmentImage {
  url: string
  width?: number
  height?: number
  alt?: string
}

export interface EnrichmentAttribute {
  key: string
  value: string | number | boolean
  label?: string
  /** 上游的展示提示：number / rating / date / percent / text / duration */
  format?: string
}

export interface EnrichmentResult {
  title: string
  description?: string
  /** 卡片跳转的地址。self 类是**站内相对路径**（`/posts/…`），其余是绝对地址 */
  url: string
  category?: string
  subtype?: string
  thumbnailImage?: EnrichmentImage
  previewImage?: EnrichmentImage
  attributes?: EnrichmentAttribute[]
  /** provider 自决的主色；0.7 的卡片不消费，保留给后续版式 */
  color?: string
}

/**
 * 一张按 URL 索引的表。
 *
 * 两种形态都要收：详情接口给的是普通对象（RSC 可直接传），渲染器内部要的是 Map
 * （每段都要查一次）。`toEnrichmentIndex` 负责统一。
 */
export type EnrichmentIndex =
  ReadonlyMap<string, EnrichmentResult> | Record<string, EnrichmentResult>

export function toEnrichmentIndex(
  index: EnrichmentIndex | undefined,
): ReadonlyMap<string, EnrichmentResult> {
  if (!index) return new Map()
  return index instanceof Map ? index : new Map(Object.entries(index))
}
