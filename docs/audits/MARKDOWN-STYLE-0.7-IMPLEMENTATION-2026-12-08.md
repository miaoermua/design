# Markdown 样式 0.7 起步版 · 实施报告（2026-12-08）

> 任务卡 c_3dmlte「实现 markdown 样式基础（0.7 起步版）」的验收证据。
> 依据：`docs/MARKDOWN-STYLE.md`（工作区参考稿，不提交）+ `MARKDOWN-STYLE-ISSUES-2026-12-08.md`。
>
> **状态追记（2026-12-09）**：本报告记录的是 `cd117ef` 提交时点的实测状态。此后日记首字下沉被撤
> （`36ab060`：用户不要首字大字效果，首段回归普通 2em 首行缩进，`diary-07.mjs` 同步改为只查缩进），
> 同批并行落地的还有 Copyright / CC 徽标（`4a85af3`、`7cbd284`、`468d46e`）、stale banner 文案
> （`9de8dac`）、链接下划线生长（`c724bd4`）。本文正文中原有「首字下沉实测」一条按此理解为**已被撤回的试点**。
> 截至追记时 `pnpm test` 为 105 文件 / 1657 用例全绿（并行工作新增 8 例）。

## 提交清单（v0.7，未 push）

| Commit | 内容 |
| --- | --- |
| `d77e280` | DESIGN-SYSTEM.md §10/§5.2/§14.13 与 0.7 定案同步（符号引用，无行号） |
| `394eeab` | `--inline-code-ink` → `--scrim-ink`；`--font-mono` 删 JetBrains Mono；新增 `--table-stripe-bg`、`--prose-quote-wash` |
| `a8b7d7f` | prose.css 0.7 排版与间距阶全部定案 + globals.css rounded-rule-left 同步 + small-fonts / self-hosted-fonts 测试对齐 |
| `0bdd621` | 提示块统一 `--prose-gap` 节奏、banner 正文 `--text-body`、mentions 头注修正、code-block 43.75rem 断点登记 |
| `8607aa5` | 标题三位一体注释（clamp≤4 / 锚点全覆盖 / TOC h2–h3）+ code-block 折叠滚动到第一处高亮行 + FEATURE.md 行更新 |
| `f55705d` | CSS 契约补 0.7 定案（D1 裸 pre 排除、D4 竖线归属、D3 banner 字号、间距阶/字号/token 改名/旧值禁入） |
| `4c24f05` | 样张补四处覆盖（h4、引用内行内 code+mark、嵌套引用、kbd+mark 段）+ `scripts/visual/markdown-07.mjs`、`diary-07.mjs` |
| `cd117ef` | 本报告入库 `docs/audits/`，并从 `FEATURE.md` 样式矩阵行索引 |

## 自动化验收

- `pnpm test` 全绿：105 文件 / 1649 用例（含 markdown-css-contract、design-tokens、small-fonts、typography-contract）。
- `pnpm typecheck` 干净。lint 在 `src/lib/reading/use-toc.tsx` 报的错误经 stash 对照确认为**既有问题**（与本次改动无关）。
- 新约束全部进了契约测试；small-fonts 的祖先登记随 h4/blockquote 字号变更同步更新（h4 锚点 0.7em × 16px = 11.2px）。

## 视觉实测（CDP @ Dev Server，/visual-tests/markdown）

以下为实测通过项（`node scripts/visual/markdown-07.mjs`，临时截图不入库）：

- 字号：h4 16px/600；h3 行高 27px（1.5×18）；行内 code 14px + JetBrains Mono；引用内 code 14px；`.katex` 17.68px（17×1.04）。
- em 复利禁令：blockquote 正文 17px 与正文同。
- 间距阶：`--prose-gap-tight/.5em`、`base 1.35em`、`wide 1.9em`、`section 2.6em`；callout/banner/details 顶部并入阶 32.3px；h2 62.4px（2.6em × 自身 24px，与改前一致）；首尾块贴边；figure 32.3px。
- 结构：D4 竖线 2px solid `--accent-soft` 且无 `::before` 画线；zebra 偶/奇行底色不同；li 单段 `display: inline`；链接 hover 生长规则在册（静置 0% / hover 100%）；`--scrim-ink` 有值；`--font-mono` 无 JetBrains。
- 暗色主题渲染正常（截图人工复核）。
- 日记试点：`/notes/13` 首字下沉实测（40.8px Noto Serif SC，float left）——**该试点已于 `36ab060` 撤回**，现为普通 2em 首行缩进；`scripts/visual/diary-07.mjs` 已同步改为只验缩进与通栏引用。

## NOT TESTED / 待人工复核

- **D2 mark 与 B3 kbd 的浏览器实测**：Dev Server 缓存了旧样张（`readFileSync` 快照，需模块重编译才更新），后加的 kbd/mark 段未进 SSR 输出。管线存活已用 vitest 验证（渲染器确实产出 `<kbd>`/`<mark>`）。**补验方式**：重启 dev server 后跑 `node scripts/visual/markdown-07.mjs`。
- **D1 裸 pre 排除**：仅静态验证（契约测试断言选择器排除 `.mermaid-block`）。水合后 DOM 探针不可靠；对样式表规则的 CDP 检查已通过，但未截图确认双框消失。**补验方式**：人工看 `/visual-tests/markdown` 的 Mermaid 图是否单框。
- **日记通栏引用**（`--prose-quote-wash` 全宽出血）：`/notes/13` 无引用块，规则已实现但无真实日记可看。**补验方式**：找一篇含引用块的日记，或往样张日记加一段引用。

## 并行工作边界

工作区内另有未提交的 ArticleCopyright / CC 徽标功能（`article-copyright.tsx`、`cc-icon.tsx`、`article-info.tsx`、`dictionary.ts`、两个 page.tsx、`.gitignore` 及 reading.css 的 copyright 段）——**不在本次提交范围**。small-fonts 助手里 `.article-cc-badge__icon` 的祖先登记为守卫合规所需（该 em 规则存在于并行改动中），已随 `a8b7d7f` 提交，供该功能落地时复用。
