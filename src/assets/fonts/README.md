# 自托管字体（Phase 4A 起）

Folio 的 Web Font 随仓库托管，运行期不请求任何第三方字体服务。

| 角色                    | 字族           | 字重轴          | 文件                                                 |
| ----------------------- | -------------- | --------------- | ---------------------------------------------------- |
| 中文无衬线（正文 / UI） | Noto Sans SC   | 100–900（可变） | `noto-sans-sc/*.woff2`（101 片，4.29 MB）            |
| 中文衬线（标题 / 引用） | Noto Serif SC  | 200–900（可变） | `noto-serif-sc/*.woff2`（101 片，5.75 MB）           |
| 代码等宽（围栏代码块）  | JetBrains Mono | 100–800（可变） | `jetbrains-mono/*.woff2`（latin + latin-ext，55 KB） |

等宽分两套栈：**围栏代码块**用自托管的 `--font-code`（JetBrains Mono，CJK 回退到 Noto Sans SC）；
**其余等宽场景**（行内 code、kbd、列表序号、锚点、计数器、错误详情）仍用系统字体栈 `--font-mono`，
未引入 Web Font。覆盖范围与尚未迁移的清单见 `docs/DESIGN-SYSTEM.md` §14.13。

## 来源

- 字体：Google Fonts 官方分发（`fonts.googleapis.com` 的 CSS 接口 + `fonts.gstatic.com` 的 woff2 切片），
  即 Noto CJK 上游项目的 Web 版本；不是第三方镜像或二次打包。
- 切片方式：官方按 Unicode 区间切分的 101 个 `unicode-range` 分片，`unicode-range` 原样保留、未手工改写，
  因此不会出现「某区间的字形落在没有该字的文件里」这种丢字问题。
- JetBrains Mono 只取官方 **latin** 与 **latin-ext** 两个切片（约 55 KB）：代码以 ASCII 为主，
  变音字母与货币符号由 latin-ext 覆盖；**不含 CJK**（代码里的中文由 `--font-code` 栈里的
  `Noto Sans SC` 接手），西里尔 / 希腊 / 越南文不托管、落到系统等宽。
- 每个分片的来源 URL 记录在同目录的 `manifest.json` 中（`source` 字段），可逐片核对。
- 下载时间：Noto 两族 2026-11-11；JetBrains Mono 2026-12-08。

## 许可

- Noto Sans SC / Noto Serif SC / JetBrains Mono 均以 **SIL Open Font License 1.1** 发布。
- 许可证全文随仓库保存在 `LICENSE-OFL-NotoSansSC.txt`、`LICENSE-OFL-NotoSerifSC.txt`、
  `LICENSE-OFL-JetBrainsMono.txt`（取自 `google/fonts` 仓库 `ofl/notosanssc/OFL.txt`、
  `ofl/notoserifsc/OFL.txt`、`ofl/jetbrainsmono/OFL.txt`）。
- 版权声明：`Copyright 2012 Google Inc. All Rights Reserved.`，OFL 中的 Reserved Font Name 为 `Source`；
  本项目使用的字族名 `Noto Sans SC` / `Noto Serif SC` 不是预留名，无需改名。
  JetBrains Mono 为 `Copyright 2020 The JetBrains Mono Project Authors`，未声明 Reserved Font Name。
- 未对字形做任何修改（不改轮廓、不改 metrics、不做二次子集化），仅按官方切片原样分发。

## 重新生成

```bash
node scripts/fetch-noto-fonts.mjs           # 已有文件会跳过，仅补齐缺失
node scripts/fetch-noto-fonts.mjs --force   # 全部重新下载
```

脚本会重写 `src/design-system/styles/fonts.css`（@font-face + 语义变量覆盖）与各目录的 `manifest.json`。
字体版本升级时请一并核对许可证文本是否变化。

**JetBrains Mono 不在这个脚本里**：`code-fonts.css` 与 `jetbrains-mono/manifest.json` 是手工维护的
（`fonts.css` 的契约测试按「101 片 × 2 族」钉死了 @font-face 数量与字族登记，不适合混入切片数不同的
拉丁字族）。升级时手工替换 woff2、同步 `manifest.json` 的 `source` / `bytes` / `unicodeRange` 即可。

## 注意

- `fonts.css` 是生成物，不要手工改；`code-fonts.css` 是手工维护的，两者都只声明 `@font-face`，
  字体栈只定义在 `tokens.css`。
- 字体文件由 CSS 里的 `url()` 引用，经 Next.js 构建后落在 `/_next/static/media/`（带内容哈希、可长期缓存）。
- 变量字体在 Chrome DevTools 的 `CSS.getPlatformFontsForNode` 里可能显示为默认实例名（如 `Noto Sans SC Thin`），
  这是该字体 PostScript 名的默认实例，不代表实际按 Thin 渲染；字重轴由 `font-weight: 100 900` 生效。
