/**
 * 手写摘要兜底（与 AI 摘要卡互斥）
 *
 * 阅读页摘要位的三级瀑布（2026-12-09 对照 Shiro / Kami 后定下）：
 *   1. AI 摘要有 → `AISummaryCard`；
 *   2. AI 没有、作者写了手写摘要 → 本组件；
 *   3. 都没有 → 什么都不显示（刻意不用正文前几句硬凑——
 *      半截话挂在开头比没有更像 bug）。
 *
 * 讨论过「要不要做手写 ↔ AI 的切换入口」，结论是不做：两者同时存在
 * 的文章本来就少，真出现「AI 摘要差、手写摘要好」的情况，该修的是
 * 生成管线而不是给读者加开关。这条结论记录在 docs/FEATURE.md，
 * 将来想做随时可以推翻。
 *
 * 手写摘要无论显示与否都会进 metadata / JSON-LD / RSS——这里只决定
 * 「页面上显示哪个」。
 */
export function ArticleSummaryFallback({ summary }: { summary: string }) {
  return (
    <section className="summary-fallback">
      <p className="summary-fallback__text">{summary}</p>
    </section>
  )
}
