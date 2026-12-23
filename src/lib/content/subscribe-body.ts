import { Marked } from 'marked'
import sanitizeHtml from 'sanitize-html'
import type { Locale } from '@/lib/i18n/config'

/**
 * 订阅弹窗正文的小号 Markdown 渲染器（仅服务端）
 *
 * 为什么不复用 `renderMarkdown()`：那条管线为**文章正文**服务，会挂
 * Shiki 高亮、标题锚点、目录、链接卡片、相册、脚注、mention……为一两句
 * 「这个渠道是什么」把整套东西跑一遍，既慢又给配置作者开放了远大于需要的
 * 注入面（相册容器、mermaid、iframe）。这里只要「一段有链接有强调的说明」。
 *
 * 安全策略比正文更紧，逐条写清楚：
 *   - marked 关掉 **raw HTML**：配置里的 `<script>` / `<img onerror>` 走不到输出，
 *     连转义后的原样文本都不会留下（按 CommonMark 当普通文本处理）；
 *   - 标签白名单只有 12 个：p / br / strong / em / del / code / pre / a /
 *     ul / ol / li / blockquote / hr。没有 img、没有 iframe、没有 table——
 *     说明文字里放这些不是「写错」就是「想干别的」；
 *   - 链接只留 `href`，协议只放行 http / https 与**站内根路径**（`/feed`）。
 *     `javascript:` / `data:` / `vbscript:` 一律剥掉——sanitize-html 在这里
 *     是删属性而不是删元素，所以坏链接会退化成一段纯文本，而不是消失；
 *   - 其余属性一律清空（`on*`、`style`、`class`、`target` 都不放过），
 *     站外链接的 `target` / `rel` 由 `transformTags` **强制写入**，
 *     配置作者写的同名属性会被覆盖——不是「信任后放行」，而是「我不读你写的值」。
 *
 * 站内相对链接（`/feed` 这种）不加 `target="_blank"`：在自己站点内跳到
 * 另一个页面还是留在同一个阅读上下文里更自然，也避免每次订阅都多开一个标签。
 */

/**
 * placeholder 的做法：把站内路径先标记成一个不会出现在正文里的前缀，
 * 让 sanitize-html 的协议白名单放行之后再换回来。
 *
 * 为什么不直接给 `allowedSchemes` 加 `''`：那会让所有「没有冒号的字符串」
 * 都被当成合法地址，正是 `javascript:` 变体想钻的空子。这里只放行
 * **明确以单个 `/` 开头**的相对地址，并且前缀是本次渲染现生成的固定串。
 */
const INTERNAL_PREFIX = 'folio-internal:'

/**
 * marked 的 **raw HTML 转义**。
 *
 * marked 没有「关掉 HTML」的开关（`html` 只是识别开关，不是允许开关），
 * 默认会把 `<script>`、`<img onerror>` 原样拼进输出。这里覆盖 `html`
 * 渲染器把标签按文本转义：配置里写 `<b>` 就显示成 `<b>`，不变成标签。
 * sanitize-html 还有第二道白名单，但「不让标签进来」比「进来后再删」更稳。
 */
const MARKED = new Marked({
  gfm: true,
  async: false,
  renderer: {
    html({ text }) {
      return text.replace(/</g, '&lt;').replace(/>/g, '&gt;')
    },
  },
})

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'p',
    'br',
    'strong',
    'em',
    'del',
    'code',
    'pre',
    'a',
    'ul',
    'ol',
    'li',
    'blockquote',
    'hr',
  ],
  // `target` / `rel` 必须出现在白名单里：transformTags 写进去的属性
  // 之后还会被 sanitize-html 的属性过滤再过一遍，不在白名单就被删掉。
  // 真正生效的值由下面的 transformTags 强制写入，配置作者写的同名属性被覆盖。
  allowedAttributes: { a: ['href', 'target', 'rel'] },
  allowedSchemes: ['http', 'https'],
  // 站内相对地址经 INTERNAL_PREFIX 中转，见上
  allowedSchemesByTag: { a: ['http', 'https', 'folio-internal'] },
  // 协议相对地址（`//host`）会继承当前页协议，配置里出现它只可能是写错，
  // 或想指向一个和站点同协议、却不受控的主机——不允许
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  transformTags: {
    a: (tagName, attribs): { tagName: string; attribs: Record<string, string> } => {
      const raw = attribs.href ?? ''
      const internal = raw.startsWith(INTERNAL_PREFIX)
      const href = internal ? raw.slice(INTERNAL_PREFIX.length) : raw

      // 协议相对地址（//host）不在允许清单里：直接不出发 href，
      // 而不是让 sanitize-html 剥掉 href 后留下一个带 target / rel 的空壳
      if (/^\s*\/\//.test(href)) return { tagName, attribs: {} }
      // 没有可用的 href（被协议白名单剥掉了）：不要留 target / rel 装成一个链接
      if (!href) return { tagName, attribs: {} }
      // 站内相对链接只留 href；站外链接强制新窗口打开并切断 referrer
      if (internal) return { tagName, attribs: { href } }
      return {
        tagName,
        attribs: { href, target: '_blank', rel: 'noopener noreferrer' },
      }
    },
  },
}

/** 站内根路径（单个 `/`，不能是 `//host`）换成带前缀的中转值 */
function tagInternalLinks(markdown: string): string {
  return markdown.replace(/\]\((\/(?!\/)[^)\s]*)\)/g, `](${INTERNAL_PREFIX}$1)`)
}

/**
 * 把一段 markdown 渲染成可以直接放进弹窗的 HTML。
 *
 * 同步函数：调用方是 RSC（页面已经在等配置与正文），没有理由让它变成异步。
 * `locale` 目前只做兜底语种标记（`lang` 由外层容器决定），保留参数是为了
 * 与其它内容渲染入口的签名一致，将来要做「按语种处理标点/换行」时不必再改签名。
 */
export function renderSubscribeBody(markdown: string, locale: Locale): string {
  void locale
  const source = markdown.trim()
  if (!source) return ''

  const raw = MARKED.parse(tagInternalLinks(source), { async: false })
  return sanitizeHtml(raw, SANITIZE_OPTIONS).trim()
}
