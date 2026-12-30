/**
 * Theme 配置 — 类型定义
 *
 * 数据来自 Mix Space 的 YAML Snippet（`GET /snippets/theme/:name`）。
 *
 * 协议事实（已核对 core v5.0.0 `snippet.service.ts`）：
 *   - 写入时 `SnippetService.validateTypeAndCleanup()` 用 `js-yaml` 的 `load()` 校验 raw；
 *   - 读取时 `getPublicSnippetByName()` → `attachSnippet()` 里
 *     `Reflect.set(model, 'data', load(model.raw))`，最终 `return res.data`。
 *
 * 即**后端返回的是已解析的 JSON 对象，不是 YAML 字符串**。
 * 因此本模块不做 YAML 解析，只做对象形状校验 —— 这样既不重复解析，
 * 也不引入前端 YAML 库（避免原型污染与自定义标签风险）。
 *
 * 所有字段都是可选的：Snippet 缺失、字段缺失、字段非法，都退化为默认值。
 */

/**
 * 站点级配置。
 *
 * `favicon` 与 Kami 的 `site.favicon` 同形：可以是 http(s) 绝对地址
 * （例：`https://cdn.example.com/logo/favicon.ico`），也可以是站内根路径
 * （例：`/favicon.svg`）。null 表示未配置，退回 theme 自带的 `icon.svg`。
 */
export interface ThemeSite {
  favicon: string | null
}

export interface ThemeIcp {
  enabled: boolean
  label: string | null
  url: string | null
}

export interface ThemeFooter {
  /** 起始年份，用于页脚 `Since 2021`；null 表示不配置，退回当前年 */
  since: number | null
  icp: ThemeIcp
  /** Shiro 式分类导航；分组与链接顺序即展示顺序 */
  linkSections: ThemeFooterLinkSection[]
}

export interface ThemeFooterLinkSection {
  name: string
  links: ThemeFooterLink[]
}

/** Shiro 式页脚链接：站内路径或外部地址，external 必须与地址类型一致 */
export interface ThemeFooterLink {
  name: string
  href: string
  external: boolean
}

/**
 * 图标来源类型。
 *
 * 三种类型的能力**并不对等**，这一点必须写在类型里而不是留给读者猜：
 *   - `builtin`：主题自带的纯内联 SVG，随 RSC payload 一起到达，永远可用；
 *   - `css`：一个图标字体 class 名，只有当 `iconStylesheets` 真的声明了
 *     对应样式表时才有意义，否则浏览器无从解析这个 class；
 *   - `iconify`：图标标识（如 `mingcute:telegram-fill`），由渲染层按
 *     静态白名单映射成 mingcute 的构建期图标 class；白名单外的名字
 *     降级为 builtin 的兜底图形。不请求 Iconify API。
 */
export type SocialIconType = 'builtin' | 'css' | 'iconify'

export interface ThemeSocialIcon {
  type: SocialIconType
  /**
   * `builtin` → 内置图标键（如 `github`）
   * `css` → 一个或多个 class 名，空格分隔（如 `fa fa-at`）
   * `iconify` → 图标标识（如 `mingcute:telegram-fill`）
   */
  name: string
}

/**
 * 单个社交项目。
 *
 * 每一项都自带地址，不由平台键推导 URL。因此同一平台可以出现多次
 * （例如两个 Telegram 频道），也不会因为平台名相同而互相覆盖。
 */
export interface ThemeSocialItem {
  /** 展示标题；缺失时由解析层用主机名兜底，不会留下无标题的链接 */
  title: string
  /** 已校验：http(s) 绝对地址或 mailto: */
  url: string
  /** null 表示不指定图标，由渲染层显示通用兜底图形 */
  icon: ThemeSocialIcon | null
  /** 已校验为安全的颜色字面量（hex 或 var(--accent-strong)）；null 表示用主题默认色 */
  color: string | null
  /**
   * 是否同时作为「频道订阅」出现在订阅弹窗里。
   *
   * 默认 false：社交链接不等于订阅频道，只有显式声明 `channel: true` 的项
   * 才会进弹窗。弹窗不重新维护一套标题 / 图标 / 地址，直接复用本项。
   *
   * @deprecated 新配置请用 `theme.subscribe.items`。这一项只作为**迁移兼容**
   * 保留：仍然生效，但排在 `subscribe.items` 之后，且没有描述字段
   * （`social` 的模型里没有「说明」这个概念，硬塞一个等于把两套语义混在一起）。
   * 老站点照原样跑，新站点不该再往这里写。
   */
  channel: boolean
}

export interface ThemeSocial {
  enabled: boolean
  /**
   * 社交项目的唯一展示来源，顺序即展示顺序。
   * 后端用户资料中的 `social_ids` 只保留在 API 数据模型中，不自动补出社交图标或链接。
   */
  items: ThemeSocialItem[]
  /**
   * 为 `css` 类型图标准备的样式表地址（已校验、去重、截断）。
   *
   * 与 `custom.css` 分开配置，是因为两者的语义不同：`custom.css` 是
   * 「整体外观覆盖」，这里只是「图标字体」，混在一起会让「我只想加一个
   * 图标字体」变成「我顺手改了整个站点的样式」。
   */
  iconStylesheets: string[]
}

/**
 * 订阅渠道的通用形状（邮件 / Folo / RSS / 浏览器通知共用）。
 *
 * 三个字段都允许 null，语义是「用主题自带的默认」而不是「关闭」——
 * 关闭只有 `enabled: false` 一种写法。这样站长想换一句文案不必重新写
 * 标题 / 图标，也不会因为漏写某个字段就把整条渠道弄没了。
 */
export interface ThemeSubscribeChannelConfig {
  /** 是否出现在订阅弹窗的选择器里；默认 true */
  enabled: boolean
  /** 选择器与正文标题；null → 用 i18n 默认标题 */
  title: string | null
  /** 正文说明，markdown；null → 用 i18n 默认描述 */
  description: string | null
  /** null → 渲染层回落到该地址的 favicon */
  icon: ThemeSocialIcon | null
}

/** 带跳转地址的内置渠道（当前只有 Folo） */
export interface ThemeSubscribeLinkConfig extends ThemeSubscribeChannelConfig {
  /** 站点地址；null → 代码默认（Folo 的 https://app.folo.is/） */
  url: string | null
}

/**
 * 自定义订阅入口（Telegram 频道、微信群之类）。
 *
 * 为什么必须有这一项：外部订阅渠道不是标准协议的一部分，主题不可能
 * 预置一份名单——名字、地址、图标、配色都只有站长知道。把它写进配置
 * 而不是代码，意味着加一个渠道不需要改主题。
 *
 * 与 `social.items[]` 的区别：这里只服务订阅弹窗，`title` 必填（缺了
 * 用主机名兜底）、可带一段 markdown 描述；社交链接不会因为「都是外链」
 * 被自动搬进来。
 */
export interface ThemeSubscribeCustomItem {
  /** 展示标题；缺失时由解析层用主机名兜底（与 social 一致） */
  title: string
  /** 仅 http(s) 绝对地址；mailto / javascript / data / 协议相对一律拒绝 */
  url: string
  icon: ThemeSocialIcon | null
  /** 已校验为安全的颜色字面量（hex 或 var(--accent-strong)） */
  color: string | null
  /** 正文说明，markdown；null 表示不额外说明 */
  description: string | null
}

/**
 * 订阅弹窗的配置（`theme.subscribe`）。
 *
 * 与 `social` **解耦**是刻意的：社交链接是「关于我」，订阅渠道是「跟着我」，
 * 两组东西的生命周期不同（关掉社交行不该让订阅入口消失）。解耦的代价是
 * 老配置里 `social.items[].channel: true` 的写法需要兼容——那批条目仍然
 * 作为**已弃用**的自定义项排在 `items` 之后生效，见 `subscribe.ts`。
 */
export interface ThemeSubscribe {
  /* 没有总开关：订阅入口是主题的固定能力（与 social 的 `enabled` 不同），
     不配置时就用下面四项的默认值，所以也不存在「整个订阅关掉」这个状态。
     要关某一条渠道写它自己的 `enabled: false`。 */
  email: ThemeSubscribeChannelConfig
  folo: ThemeSubscribeLinkConfig
  rss: ThemeSubscribeChannelConfig
  notifications: ThemeSubscribeChannelConfig
  /** 自定义入口，配置顺序即展示顺序（排在四个内置项之后）；上限 12 条 */
  items: ThemeSubscribeCustomItem[]
}

export interface ThemeCustom {
  /**
   * 外部样式表地址列表（已校验、已去重、已截断）。
   *
   * 语义与 Kami 一致：`custom.css` 是**外部 CSS URL 数组**，由服务端渲染成
   * `<link rel="stylesheet">`。空数组表示不输出任何 link。
   *
   * 刻意不接受内联 CSS 字符串：内联样式需要「让配置里的文本进入 HTML」，
   * 而那正是注入面。改成 URL 之后，配置只能决定「去加载哪个已存在的文件」，
   * 不再能决定「HTML 里出现什么内容」。
   */
  css: string[]
}

export interface ThemeHomepageSection {
  enabled: boolean
  /** 仅 articles / notes 有意义；已做上下限收敛 */
  limit: number
}

/**
 * Hero 标题模板中的单个元素。
 *
 * 兼容 Shiro 的 `config.hero.title.template` 格式：
 * 每个元素有 type（渲染成对应 HTML 标签）、text（文字内容）、class（样式类名）。
 *
 * type 只接受安全的内联/块级标签：h1 / h2 / span / code / br。
 * 不接受 script / style / iframe 等危险标签——这是配置注入面。
 */
export interface ThemeHeroTitleElement {
  /** 渲染成对应的 HTML 标签 */
  type: 'h1' | 'h2' | 'span' | 'code' | 'br'
  /** 文字内容；br 类型时为 null */
  text: string | null
  /** CSS 类名（Tailwind 或自定义）；null 表示不附加额外样式 */
  class: string | null
}

export interface ThemeHeroTitle {
  template: ThemeHeroTitleElement[]
}

/**
 * Hero 配置。
 *
 * 兼容 Shiro 的 `config.hero` 格式。配置存在时首页使用整屏居中 Hero 布局，
 * 不配置时保持 Folio 经典的横排 Personal Brand 区块——两种布局对读者的感受
 * 完全不同，不能在不知情的情况下切换，所以默认值是 null 而不是空对象。
 */
export interface ThemeHero {
  title: ThemeHeroTitle
  /** 简介文字，显示在标题下方 */
  description: string | null
}

export interface ThemeHomepage {
  profile: ThemeHomepageSection
  articles: ThemeHomepageSection
  notes: ThemeHomepageSection
  /** 首页日记区之后的自定义入口行；点赞 / 订阅两个内置入口不在配置里 */
  more: ThemeHomepageMore
  /**
   * Hero 区块配置。
   *
   * 兼容 Shiro 的 `config.hero` 格式：配置了就渲染整屏居中 Hero，
   * 不配置（null）就保持 Folio 经典的横排 Personal Brand 区块。
   * 两种布局共存在同一个首页组件里，由这个字段决定走哪条路。
   */
  hero: ThemeHero | null
}

/**
 * 首页「更多」区块：只装**自定义链接**。
 *
 * 「点赞」和「订阅」是组件内置的固定两个入口（对齐 Shiro 的 Windsock：
 * 两个按钮硬编码在页面里），它们不在这份配置里、也不受它影响——
 * 写不写 `items` 都不会让这两个消失。
 *
 * 因此条目没有 `type` 字段：老配置里 `type: like/subscribe` 的写法
 * 因为没有 `url` 会被解析器直接丢弃（不做兼容层）。
 */
export interface ThemeHomepageMore {
  items: ThemeHomepageMoreItem[]
}

export interface ThemeHomepageMoreItem {
  title: string
  /** 站内路径或 http(s) 绝对地址；缺失或非法时该条目被丢弃 */
  url: string
  /** 图标描述（与社交图标共用同一套 builtin / css 体系） */
  icon: ThemeSocialIcon | null
  /** 品牌色 / 主题色；null 时用默认色 */
  color: string | null
}

/** 单张赞赏二维码：名称只用于展示，地址已校验为 http(s) 绝对地址 */
export interface ThemeDonateQrcode {
  name: string
  url: string
}

export interface ThemeDonate {
  /** 只有显式 `true` 才显示入口 */
  enabled: boolean
  /** 入口文案，默认「赞赏」 */
  label: string
  /** 按配置顺序展示；非法条目已在解析阶段丢弃 */
  qrcode: ThemeDonateQrcode[]
  /** 可选的赞赏说明 Pages；非法或过长地址会置为 null */
  pagesUrl: string | null
}

/**
 * 友链页「可见状态」的字面名。
 *
 * 与 core 的 `LinkState` 一一对应：`pass` = 0 已通过、`pending` = 1 审核中、
 * `expired` = 2 已过期。
 *
 * 刻意**只留这三个名字**：
 *   - 3（已屏蔽）/ 4（已拒绝）不在这份词表里。那是 Core 的审核决定，
 *     主题配置无权改写 —— 配置能表达的值域里没有它们，就不存在「写对了就能展示」。
 *   - 也不接受数字。`0/1/2` 是什么全靠记，配置作者看字面名才知道自己在打开什么；
 *     而且数字一旦被接受，「3 / 4」就只是差一个字符的距离。
 */
export type FriendLinkVisibleState = 'pass' | 'pending' | 'expired'

/**
 * 友链页配置。
 *
 * `visibleStates` 是白名单而不是开关集合：只有列出的状态会出现在页面上，
 * 其余状态（含 Core 的屏蔽 / 拒绝）一律不出现 —— 未知状态也按「不出现」处理，
 * 绝不 fallback 成「通过」。
 */
export interface ThemeFriends {
  /** 页头下方的 Markdown 公告；null 表示没有公告（未配置 / 非字符串 / 空串 / 超长都已归一为 null） */
  announcement: string | null
  /** 可见状态白名单；未配置或没有一项合法时回退 `[pass, expired]`（改动前的线上行为） */
  visibleStates: FriendLinkVisibleState[]
  /** 每次都把主列表（已通过的信封）打乱顺序；默认开启。过期 / 屏蔽 / 拒绝不受影响 */
  shuffle: boolean
}

/**
 * 页面装饰配置（`src/components/decoration`）。
 *
 * `ambient`、`background`、`mourning` 是三个**平级、独立启用**的子模块：
 * 只共享配置归属，不共享开关语义，也不共享实现（Canvas 粒子 vs 纯 CSS 图片 vs
 * 根元素灰度滤镜）。刻意不设 `decoration.enabled` 总开关——关掉一个不能影响另一个。
 */
export interface ThemeDecoration {
  ambient: ThemeAmbient
  background: ThemeBackground
  mourning: ThemeMourning
}

/**
 * 悼念日整站黑白（`decoration.mourning`）。
 *
 * 命中站点时区的「今天」时，`layout` 在 `<html>` 上输出 `data-mourning`，
 * 根元素挂灰度滤镜（整站含 fixed 层一起变灰——滤镜挂 html 不影响 fixed 包含块，
 * 挂 body / 容器才会，见 `.nav-glass` 注释）。当天之外什么都不做，零开销。
 *
 * `dates` 两种写法混在同一个列表里：
 *   - `MM-DD`       每年这一天（如 `12-13`）
 *   - `YYYY-MM-DD`  只此一次（如 `2026-12-30`）
 */
export interface ThemeMourning {
  /** 显式 true 才参与判定 */
  enabled: boolean
  /** 日期列表；非法条目逐条丢弃，空数组 = 不启用。配置里只写一天时可以是单个字符串（解析后归一化成数组） */
  dates: string[]
}

/**
 * 动态环境粒子（`components/decoration/ambient-layer.tsx`）。
 *
 * 默认关闭：关闭时 layout 不挂载任何 Canvas 或客户端组件，零开销。
 * `effect` 键名以效果注册表为准。
 */
export interface ThemeAmbient {
  /** 显式 true 才挂载效果 */
  enabled: boolean
  /**
   * 效果键（注册表键名）。未配置或值不在注册表里时为 `null`——
   * 渲染层因此什么都不画，绝不猜测成某个「最接近」的效果：
   * 站长配了尚未实现的效果时，正确行为是没有装饰，而不是用别的效果冒充。
   */
  effect: string | null
}

/**
 * 静态背景插画（`components/decoration/background-decoration.tsx`）。
 *
 * 默认关闭。图片必须是**透明底** PNG / WebP（白底图会在低透明度下
 * 浮出一块淡矩形），地址只接受 https。
 */
export interface ThemeBackground {
  /** 显式 true 才输出背景层 */
  enabled: boolean
  /** 图片地址；非法或未配置时为 `null`，渲染层不输出 DOM */
  image: string | null
  /** 整体不透明度（0–0.35，parser 钳制）：超过上限就等于允许整页壁纸 */
  opacity: number
}

/**
 * 顶部导航配置。
 *
 * 范围只到「更多」这一个下拉：对齐 Shiro 的「更多」subMenu 是**一份完整清单**，
 * 配了 `more.subMenu` 就整份接管（不再拼内置的 一言 / 项目，不分割成两段）；
 * 不配则退回 `ALL_NAV` 的内置项。
 *
 * ⚠️ 其它内置导航入口（首页 / 文章 / 日记 / 探索 / 友链）的**排序、删除、改名
 * 暂不考虑做**——要做得单独设计，别从这份配置顺手扩展。
 */
export interface ThemeNav {
  more: ThemeNavMore
}

export interface ThemeNavMore {
  /**
   * 顶栏「更多」的完整子项清单；空数组 = 退回内置的一言 / 项目。
   * 键名沿用 Shiro / Kami 的 `subMenu`（「更多」下级的原词），不另造 `items`。
   */
  subMenu: ThemeNavMoreItem[]
}

export interface ThemeNavMoreItem {
  /** 文案；缺省或非法时该条目被丢弃 */
  title: string
  /** 站内路径或 http(s) 绝对地址；缺失或非法时该条目被丢弃 */
  url: string
}

export interface ThemeConfig {
  site: ThemeSite
  footer: ThemeFooter
  nav: ThemeNav
  social: ThemeSocial
  subscribe: ThemeSubscribe
  custom: ThemeCustom
  homepage: ThemeHomepage
  donate: ThemeDonate
  friends: ThemeFriends
  bandevtool: { enabled: boolean }
  decoration: ThemeDecoration
}

/** Repository 的原始返回：配置对象 + 诊断信息 */
export type ThemeConfigStatus =
  /** 读取成功并解析出对象 */
  | 'ok'
  /** Snippet 不存在（404）——正常状态，不是错误 */
  | 'missing'
  /** 网络异常 / 超时 */
  | 'unavailable'
  /** 响应不是普通对象（数组、字符串、null） */
  | 'invalid'
  /** Snippet 存在但被标记为 private */
  | 'forbidden'

export interface ThemeConfigResult {
  /** 已合并默认值的结果；任何失败都返回默认配置，永不抛错 */
  config: ThemeConfig
  /** 远端是否真的返回了可用配置（用于诊断与测试） */
  status: ThemeConfigStatus
}
