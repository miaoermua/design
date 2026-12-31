import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * 设计契约测试的共享工具
 *
 * 只放「被两个以上测试用到」的解析能力：文件遍历、CSS 注释剥离、Token 定义/引用提取、
 * 调色板读取、WCAG 对比度。不在这里放断言逻辑 —— 规则留在各自的测试文件里，
 * 这样某条规则失败时能直接看到是哪条契约被破坏。
 */

export const ROOT = process.cwd()
export const SRC = join(ROOT, 'src')
export const TOKENS = join(SRC, 'design-system/tokens/tokens.css')
export const DOC = join(ROOT, 'docs/DESIGN-SYSTEM.md')

/** 由运行时代码提供、不在本项目 CSS 里定义的变量前缀 */
export const EXTERNAL_PREFIXES = ['--tw-', '--shiki', '--katex', '--mermaid', '--hljs']

/**
 * 语义别名层里当前「没有消费者」的 Token。
 *
 * 这是一份**白名单式的债务登记**，不是认可：
 *   - 新出现的死别名会让测试失败，逼你在同一批里补文档或补消费；
 *   - 一旦某个 Token 被真正使用，它必须从这份名单里消失。
 * 当前为空：唯一登记的 `--surface-glass` 已删除（预留的玻璃基色，
 * 冰面边框由 --edge-frost 驱动，浮层高光是 --material-glass-rim）；新增别名必须自带消费者。
 *
 * 判定口径见 `isDeadAlias`：别名层不生成 Tailwind 工具类，唯一消费方式是 var()。
 * 只被 tokens.css 内部其它 Token 引用的（如 --focus-ring-color、--shadow-color）
 * 属于定义链，**不算死 Token**；调色板层可能通过工具类被消费，静态扫描无法可靠判定，
 * 因此不在这份名单里断言。
 */
export const KNOWN_DEAD_ALIASES = [] as const

/** 由 @theme 生成、当前源码里既无 var() 也无同名工具类的动效 Token */
export const KNOWN_UNUSED_MOTION_TOKENS = ['--ease-in-out-soft'] as const

/**
 * 由内联 `style` 在运行期注入的 CSS 自定义属性。
 *
 * 它们不是设计 Token，而是**每次渲染都不同的局部参数**（第几个字符、第几个块），
 * 因此不该也**不能**写进 `tokens.css`——写死一个值就等于把动画参数固定成常量。
 *
 * 判定条件（三者必须同时成立，缺一不算）：
 *   1. 消费处带 fallback，例如 `var(--char-index, 0)`，CSS 单独加载也不会失效；
 *   2. 源码里有 `style={{ '--x': ... }}` 的注入点；
 *   3. 名字不带 Token 语义前缀（不是 `--text-` / `--surface-` / `--nav-` 这类）。
 *
 * 这份名单同样是**债务登记式白名单**：新增一项必须补理由，否则测试失败。
 */
export const RUNTIME_INJECTED_PROPERTIES: Record<string, string> = {
  '--char-index': 'home/hero.tsx 逐字错峰动画：每个字符的序号，消费处带 `, 0` fallback',
  '--block-delay': 'home/hero.tsx 区块入场延迟：每个块的毫秒数，消费处带 `, 0ms` fallback',
  '--details-block-size':
    'details-motion-enhancer.tsx 兜底动画写入的折叠内容高度，消费处带 `, 0` / `, auto` fallback',
  '--emoji-rows': 'comments/emoji-picker.tsx 每组表情的行数，用来给未挂载的组占高度，消费处带 `, 1` fallback',
}

export function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

/**
 * 相对仓库根的路径，**统一用正斜杠**。
 *
 * `node:path.relative()` 在 Windows 上返回 `src\app\globals.css`。而测试里的例外清单
 * 与文档一律写 `src/app/globals.css` —— 直接拿返回值去查表会恒不命中：例外清单里的
 * 条目全部变成"失效项"，同时每一条本该被放行的引用都变成"违例"。这两种表现互相
 * 抵消不掉，最终就是**整条守卫静默失效**（Windows 上是常红，Linux 上才是真绿）。
 *
 * 路径在这里归一，而不是在每张表里准备两份 key：一份事实只写一遍。
 */
export function relativeToRoot(file: string, root: string = ROOT): string {
  return relative(root, file).replaceAll('\\', '/')
}

/**
 * 去掉 JS / TS 注释，为「扫字面量」一类断言服务。
 *
 * 为什么必须剥：`postmark.tsx` 的文件头注释用 `#41527e` / `#3a4561` 解释配色
 * 来源，`tag-note-list.tsx` 用十六进制解释哈希常量。把它们当"硬编码颜色"报出来，
 * 等于把**说明文字**判成**违规代码**——测试会长期红着，然后所有人学会无视它。
 *
 * 只处理本项目实际存在的两种形态，不做完整 parser：
 *   - `/* … *\/` 块注释（含 JSDoc）
 *   - 行注释，但 `://` 里的 `//` 不算（URL 与协议相对地址都含它）
 * 字符串里的 `//`（如 `'https://…'`）同样被 `://` 规则保住；
 * 代价是字符串里出现 `// 说明` 这种内容会被误剥——本项目没有这种写法，
 * 真出现时也只会让断言变宽松，不会变严。
 */
export function stripJsComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:/\w])\/\/[^\n]*/g, '$1')
}

/**
 * 把 CRLF 归一成 LF，供"按行"做字符串匹配的地方使用。
 *
 * 仓库里存的是 LF，但 `core.autocrlf=true` 的 Windows 检出是 CRLF。凡是拿
 * `'...\n...'` 这样的多行选择器去 `indexOf` 的断言，在 CRLF 检出上会恒 miss ——
 * 表现是"样式里明明有这个选择器，测试却说找不到"。
 */
export function normalizeEol(text: string): string {
  return text.replaceAll('\r\n', '\n')
}

/**
 * 去掉 CSS 注释。
 *
 * 注释里的 Token 名不算消费者 —— `tokens.css:118` 的说明文字提到 `--shadow-color`，
 * 把它当引用会让死 Token 检查看不见真实情况。
 */
export function stripCssComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '')
}

/**
 * 去掉 url(...) 与带引号的字符串。
 *
 * 材质层的 data URI（`tokens.css:178`）里有 `%23` 之类的转义与长串十六进制字符，
 * 片段引用 `url(#id)` 也以 `#` 开头 —— 它们都不是颜色字面量。
 */
export function stripNonColorLiterals(text: string): string {
  return text.replace(/url\((?:[^()]|\([^()]*\))*\)/gi, '').replace(/"(?:[^"\\]|\\.)*"/g, '""')
}

/**
 * 收集 CSS 里的 Token **定义**。
 *
 * 只承认「行首（可缩进）紧跟 `--x:`」的声明位置。不锚定行首会把选择器误判成定义：
 * `.md-mention--tw::before` 里的 `--tw:`、`.prose--compact {` 里的 `--compact:`
 * 都会伪装成 Token 名。
 */
export function cssDefinitions(cssText: string): Set<string> {
  const names = new Set<string>()
  for (const match of stripCssComments(cssText).matchAll(/^\s*(--[a-z0-9-]+)\s*:/gim)) {
    names.add(match[1])
  }
  return names
}

/** 收集 var() 引用。`var(--x` 的写法没有歧义，不需要锚定。 */
export function cssVarReferences(text: string): Set<string> {
  const names = new Set<string>()
  for (const match of text.matchAll(/var\(\s*(--[a-z0-9-]+)/gi)) names.add(match[1])
  return names
}

/** 取 tokens.css 里某个选择器块的文本（用于区分亮色 @theme 与暗色覆盖） */
export function tokensSection(section: 'light' | 'dark' | 'root'): string {
  const text = readFileSync(TOKENS, 'utf8')

  if (section === 'dark') {
    const start = text.indexOf("[data-theme='dark']")
    if (start === -1) throw new Error("tokens.css 里找不到 [data-theme='dark'] 块")
    return text.slice(start)
  }

  const darkStart = text.indexOf("[data-theme='dark']")
  const rootStart = text.indexOf(':root')
  if (section === 'root') {
    if (rootStart === -1) throw new Error('tokens.css 里找不到 :root 块')
    return text.slice(rootStart, darkStart === -1 ? undefined : darkStart)
  }
  return text.slice(0, darkStart === -1 ? text.length : darkStart)
}

/**
 * 解析某一段 CSS 里的 `--color-*` HEX 定义（亮色取 @theme 段，暗色取 [data-theme] 段）。
 * 只识别 6 位 HEX —— 这也是 `color-mix()` 一类合成色不在对比度检查能力范围内的原因。
 */
export function palette(section: 'light' | 'dark'): Map<string, string> {
  const map = new Map<string, string>()
  for (const match of tokensSection(section).matchAll(
    /(--color-[a-z0-9-]+):\s*(#[0-9a-f]{6})\b/gi,
  )) {
    map.set(match[1], match[2])
  }
  return map
}

/** 解析 `:root` 里的别名定义：`--surface: var(--color-paper)` → 键值对 */
export function aliasDefinitions(): Map<string, string> {
  const map = new Map<string, string>()
  for (const match of tokensSection('root').matchAll(/^\s*(--[a-z0-9-]+)\s*:\s*([\s\S]+?);/gim)) {
    map.set(match[1], match[2].replace(/\s+/g, ' ').trim())
  }
  return map
}

/**
 * 解析 `@theme` / `:root` 里的 Token 值（字号、间距、圆角、阴影、动效、版心与布局轨道）。
 *
 * 前缀按"族"列举而不是 `--[a-z-]+` 全收：全收会把 `--color-*`、`--nav-*`、`--material-*`
 * 一起卷进来，那些族各有自己的文档章节与断言口径。新增一族（如 `--measure-*`）时必须
 * 在这里登记，否则它在 §6 的"存在性 + 精确值"断言里会被判成"源码里不存在"。
 */
export function themeValues(): Map<string, string> {
  const map = new Map<string, string>()
  const block = tokensSection('light')
  const pattern =
    /^\s*(--(?:text|spacing|space|radius|border|container|shadow|ease|duration|font|measure|rail|shell|gap|pad|z|stagger)-[a-z0-9-]+)\s*:\s*([\s\S]+?);/gim
  for (const match of block.matchAll(pattern)) {
    map.set(match[1], match[2].replace(/\s+/g, ' ').trim())
  }
  return map
}

/* ── 颜色合成（供对比度矩阵测试使用） ──────────────────────────────
 *
 * CSS `color-mix(in oklab, …)` 与浏览器一致的做法：sRGB → 线性 sRGB → LMS →
 * OKLab，按权重插值，再逆变换回 sRGB。用 sRGB 逐通道近似冒充 OKLab 结果会让
 * 8% 底纹这类混合产生可见误差，因此这里单独实现，不做近似。
 *
 * 只支持本项目实际出现的两种形状：
 *   color-mix(in oklab, A p%, B)              → mixOklab(A, B, p/100)
 *   color-mix(in srgb,  A p%, transparent)    → composite(A, p/100, 背后底色)
 *
 * 与浏览器的已知差异：这里在每一步末尾量化到 8bit，浏览器在合成末端才量化；
 * 单通道可能有 ±1 的差，对比度末尾约 ±0.01。断言都用 ≥4.5/≥3 且留出余量。
 */
export type Rgb = [number, number, number] // 每通道 0..1

export function hexToRgb(hex: string): Rgb {
  const h = hex.replace('#', '')
  return [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16) / 255) as Rgb
}

export function rgbToHex(rgb: Rgb): string {
  return (
    '#' +
    rgb
      .map((v) =>
        Math.round(Math.max(0, Math.min(1, v)) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}

const toLinear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toSrgb = (c: number): number => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)

function srgbToOklab(rgb: Rgb): Rgb {
  const [r, g, b] = rgb.map(toLinear)
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b
  const [l_, m_, s_] = [l, m, s].map((v) => Math.cbrt(v)) as Rgb
  return [
    0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  ]
}

function oklabToSrgb(lab: Rgb): Rgb {
  const [L, a, b] = lab
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.291485548 * b
  const [l, m, s] = [l_ ** 3, m_ ** 3, s_ ** 3]
  const channels = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
  return channels.map((c) => toSrgb(Math.max(0, Math.min(1, c)))) as Rgb
}

/** color-mix(in oklab, A weightA, B 1-weightA) */
export function mixOklab(a: string, b: string, weightA: number): string {
  const la = srgbToOklab(hexToRgb(a))
  const lb = srgbToOklab(hexToRgb(b))
  return rgbToHex(oklabToSrgb(la.map((v, i) => v * weightA + lb[i] * (1 - weightA)) as Rgb))
}

/** color-mix(in srgb, A weightA, B 1-weightA) */
export function mixSrgb(a: string, b: string, weightA: number): string {
  const ca = hexToRgb(a)
  const cb = hexToRgb(b)
  return rgbToHex(ca.map((v, i) => v * weightA + cb[i] * (1 - weightA)) as Rgb)
}

/** 半透明前景叠加到不透明背景（浏览器默认的 sRGB 合成） */
export function composite(fg: string, alpha: number, bg: string): string {
  const f = hexToRgb(fg)
  const b = hexToRgb(bg)
  return rgbToHex(f.map((v, i) => v * alpha + b[i] * (1 - alpha)) as Rgb)
}

export function luminance(hex: string): number {
  const channels = [1, 3, 5].map(
    (offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255,
  )
  const [r, g, b] = channels.map((value) =>
    value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  )
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(foreground: string, background: string): number {
  const a = luminance(foreground)
  const b = luminance(background)
  const lighter = Math.max(a, b)
  const darker = Math.min(a, b)
  return (lighter + 0.05) / (darker + 0.05)
}

/**
 * 按标题切分设计文档，返回 { 编号: 正文 }。
 * `## 3.` 与 `### 3.1` 都会成为键，父章节的正文在下一个任意标题处结束 —— 这样
 * 「§3.1 的表」和「整节 §14」两种粒度都能取到，不必让测试去猜标题层级。
 */
export function docSections(docText: string): Record<string, string> {
  const sections: Record<string, string> = {}
  const pattern = /^#{2,3}[ \t]+(\d+(?:\.\d+)?)[.\s]/gm
  const marks: { num: string; start: number }[] = []
  for (const match of docText.matchAll(pattern)) {
    marks.push({ num: match[1], start: (match.index as number) + match[0].length })
  }
  marks.forEach((mark, index) => {
    const end = index + 1 < marks.length ? marks[index + 1].start : docText.length
    sections[mark.num] = docText.slice(mark.start, end)
  })
  return sections
}

/** 把某个章节连同它的子章节拼在一起（如 §14 的全部小节） */
export function sectionGroup(sections: Record<string, string>, num: string): string {
  return Object.entries(sections)
    .filter(([key]) => key === num || key.startsWith(`${num}.`))
    .map(([, body]) => body)
    .join('\n')
}

/** 把一段 Markdown 表格解析成行（跳过表头与分隔行） */
export function tableRows(section: string): string[][] {
  const rows: string[][] = []
  for (const line of section.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('|')) continue
    if (/^\|[\s|:-]+\|$/.test(trimmed)) continue
    const cells = trimmed
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim())
    rows.push(cells)
  }
  // 第一行是表头
  return rows.slice(1)
}

/**
 * 从文本里取出所有 code span 形式的 CSS 变量名。
 * 贪婪匹配后再要求整段是变量写法，避免把 `--text-*` 截断成 `--text`。
 */
export function tokenNamesIn(text: string): string[] {
  const names: string[] = []
  for (const match of text.matchAll(/`(--[a-z0-9-*]+)`/gi)) {
    const name = match[1]
    if (name.endsWith('-') || name.includes('*')) continue // 截断或通配写法，不是具体 Token
    if (!names.includes(name)) names.push(name)
  }
  return names
}

/** 取出文本里所有 code span 的内容（字体名、路径这类带空格与括号的值只能这样取） */
export function codeSpans(text: string): string[] {
  return [...text.matchAll(/`([^`]+)`/g)].map((match) => match[1].trim())
}

/** 去掉 Markdown 的行内代码与加粗标记，方便比对 Token 名与数值 */
export function plain(cell: string | undefined): string {
  return (cell ?? '').replace(/`/g, '').replace(/\*\*/g, '').trim()
}
