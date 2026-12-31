/**
 * 骨架屏与真实页面的位置对比。
 *
 * 手段：骨架是流式响应的第一帧，正文到达后由一段内联脚本换上去。**禁用脚本**时
 * 这一步不会发生，页面就停在骨架帧，可以从容测量；再打开脚本重新加载，量真实内容。
 * 请求带 `Cache-Control: no-cache`，dev server 会跳过数据缓存，保证骨架帧一定出现。
 *
 * 判据：同一个锚点（标题、第一行、侧栏 …）在两帧里的 top / left / width 之差。
 * 内容长度天然不同的量（占位条宽度、数据条数）不比。
 *
 * 用法：
 *   node scripts/visual/skeleton-check.mjs --base http://127.0.0.1:3000 [--shots dir] [--tolerance 4]
 * 需要一个已经在跑的 dev server；任一锚点超出容差时以非零码退出。
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launchChrome, openPage, preparePage, navigate, screenshot, settle, sleep } from './cdp.mjs'

const arg = (name, fallback) => {
  const index = process.argv.indexOf(name)
  return index === -1 ? fallback : process.argv[index + 1]
}
const BASE = arg('--base', 'http://127.0.0.1:3000')
const SHOTS = arg('--shots', null)
const TOLERANCE = Number(arg('--tolerance', '4'))
const THEME = arg('--theme', 'light')
const WIDTHS = [1440, 820, 390]
if (SHOTS) mkdirSync(SHOTS, { recursive: true })

/**
 * 锚点：[名称, 选择器, 第几个, 最小视口宽]；同一个选择器在骨架与真实页面里都要命中。
 * 第四项用于窄屏会折行的内容：标题与标签折几行取决于文字长度，骨架无从预知。
 */
const TIMELINE = [
  ['年份线', '#main .rounded-rule-bottom', 0],
  ['首日左轨', '#main .rounded-rule-bottom + div > * > :first-child', 0],
  ['首日条目', '#main .rounded-rule-bottom + div > * > :last-child', 0],
]
const ROUTES = [
  {
    name: 'posts',
    path: '/posts',
    anchors: [
      ['置顶行', '#main .article-row', 0],
      ['侧栏搜索', '#main button', 0, 640],
      ['计数行', '#main .rounded-rule-bottom', 0, 640],
      ['第 1 行', '#main .article-row > :first-child', 1, 640],
      ['第 2 行', '#main .article-row > :first-child', 2, 640],
    ],
  },
  { name: 'notes-list', path: '/notes/list', anchors: TIMELINE },
  {
    name: 'series',
    path: await firstLink('/notes/list', /\/notes\/series\/[^"?]+/),
    anchors: TIMELINE,
  },
  {
    name: 'tags',
    path: '/tags',
    anchors: [
      ['分区标题', '#main h2', 0],
      ['纸签区', '#main .tag-notes', 0],
    ],
  },
  {
    name: 'tag',
    path: await firstLink('/tags', /\/tags\/[^"?]+/),
    anchors: [
      ['列表顶线', '#main .rounded-rule-list', 0],
      ['第 2 行', '#main .article-row', 1, 640],
    ],
  },
  {
    name: 'categories',
    path: '/categories',
    anchors: [
      ['列表顶线', '#main .rounded-rule-list', 0],
      ['第 2 行', '#main .rounded-rule-list > *', 1],
    ],
  },
  {
    name: 'category',
    path: await firstLink('/categories', /\/categories\/[^"?]+/),
    anchors: [
      ['第 1 行', '#main .article-row', 0],
      ['第 2 行', '#main .article-row', 1, 640],
    ],
  },
  {
    name: 'explore',
    path: '/explore',
    anchors: [
      ['页签', '#main [role="tablist"]', 0],
      ['年份索引', '#main .archive-year-index', 0],
      ['第 1 条', '#main .archive-entry', 0],
      ['第 2 条', '#main .archive-entry', 1, 640],
    ],
  },
  {
    name: 'friends',
    path: '/friends',
    anchors: [
      ['第 1 张', '#main .friend-postcard', 0],
      ['第 4 张', '#main .friend-postcard', 3],
    ],
  },
  {
    name: 'projects',
    path: '/projects',
    anchors: [
      ['第 1 张', '#main .rounded-rule-bottom', 0],
      ['第 2 张', '#main .rounded-rule-bottom', 1, 640],
    ],
  },
  {
    name: 'thinking',
    path: '/thinking',
    anchors: [
      ['时间', '#main .thinking__time', 0],
      ['正文', '#main .thinking-list .prose', 0],
    ],
  },
  { name: 'says', path: '/says', anchors: [['第 1 张', '#main .say-note', 0]] },
]

async function firstLink(page, pattern) {
  const html = await (await fetch(`${BASE}${page}`)).text()
  return html.match(pattern)?.[0] ?? null
}

const probe = (anchors) => `(() => {
  const box = (selector, index) => {
    const el = document.querySelectorAll(selector)[index]
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { top: Math.round(r.top + scrollY), left: Math.round(r.left), width: Math.round(r.width) }
  }
  return {
    busy: Boolean(document.querySelector('#main [aria-busy="true"]')),
    overflow: document.documentElement.scrollWidth - innerWidth,
    boxes: ${JSON.stringify(anchors)}.map(([, selector, index]) => box(selector, index)),
  }
})()`

const chrome = await launchChrome({ port: 9447 })
const failures = []

try {
  for (const width of WIDTHS) {
    for (const route of ROUTES) {
      if (!route.path) {
        console.log(`${width} ${route.name}: 跳过（没有真实条目）`)
        continue
      }
      const anchors = [['标题', '#main h1', 0], ...route.anchors].filter(
        ([, , , minWidth = 0]) => width >= minWidth,
      )
      const client = await openPage(chrome.port)
      await preparePage(client, { width, height: 900, theme: THEME })
      await client.send('Network.setExtraHTTPHeaders', { headers: { 'Cache-Control': 'no-cache' } })

      const capture = async (label, scripts) => {
        await client.send('Emulation.setScriptExecutionDisabled', { value: !scripts })
        await navigate(client, `${BASE}${route.path}`, 90000)
        if (scripts) await settle(client)
        else {
          // 根布局给无 JS 读者准备了「收起骨架」的 noscript 样式，这里要量的正是骨架
          // 主题同理：写 data-theme 的内联脚本没有执行，手动补上
          await client.evaluate(`document.querySelectorAll('noscript').forEach((n) => n.remove())
            document.documentElement.dataset.theme = '${THEME}'`)
          await sleep(900)
        }
        if (SHOTS) {
          writeFileSync(
            join(SHOTS, `${route.name}-${width}-${THEME}-${label}.png`),
            await screenshot(client),
          )
        }
        return client.evaluate(probe(anchors))
      }
      const skeleton = await capture('skeleton', false)
      const loaded = await capture('loaded', true)
      client.close()

      if (!skeleton.busy) failures.push(`${width} ${route.name}: 没有出现骨架`)
      if (loaded.busy) failures.push(`${width} ${route.name}: 内容到达后骨架仍在`)
      if (skeleton.overflow > 0) failures.push(`${width} ${route.name}: 骨架横向溢出`)

      const cells = anchors.map(([label], index) => {
        const a = skeleton.boxes[index]
        const b = loaded.boxes[index]
        if (!a || !b) {
          failures.push(`${width} ${route.name} ${label}: ${a ? '真实页面' : '骨架'}缺锚点`)
          return `${label} 缺`
        }
        const top = b.top - a.top
        const left = b.left - a.left
        if (Math.max(Math.abs(top), Math.abs(left)) > TOLERANCE) {
          failures.push(`${width} ${route.name} ${label}: top ${top}px / left ${left}px`)
        }
        return `${label} ${top}/${left}`
      })
      console.log(`${width} ${route.name}: ${cells.join(' · ')}`)
    }
  }
} finally {
  await chrome.close()
}

if (failures.length > 0) {
  console.log(`\n超出 ${TOLERANCE}px 或缺失：\n${failures.join('\n')}`)
  process.exitCode = 1
}
