/**
 * 链接 hover 生长动效（R 角长条）的一次性视觉核对：
 * 对 dev server 的 /visual-tests/markdown 实测 hover 前后的计算样式，
 * 并量出非 hover/hover 两态的 background-size 与渐变端点，不截图入库。
 * 用法：FOLIO_BASE_URL=http://127.0.0.1:3000 node scripts/visual/link-grow-check.mjs
 */
import { launchChrome, navigate, openPage, preparePage, settle } from './cdp.mjs'

const BASE = process.env.FOLIO_BASE_URL ?? 'http://127.0.0.1:3000'

const chrome = await launchChrome({ port: 9488 })
const client = await openPage(chrome.port)
await preparePage(client, { width: 1280, height: 900, theme: 'light' })
await navigate(client, `${BASE}/visual-tests/markdown`)
await settle(client, { extraDelay: 800 })

const evalJson = async (expression) => {
  const { result, exceptionDetails } = await client.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  })
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? 'eval failed')
  return result.value
}

const probe = `(() => {
  const links = [...document.querySelectorAll('.prose p > a')]
  const el = links[0]
  if (!el) return { error: 'no link found' }
  const base = getComputedStyle(el)
  const rest = {
    bgImage: base.backgroundImage.slice(0, 120),
    bgSize: base.backgroundSize,
    bgPosition: base.backgroundPosition,
    decorationColor: base.textDecorationColor,
    decorationThickness: base.textDecorationThickness,
    underlineOffset: base.textUnderlineOffset,
    transition: base.transition.slice(0, 160),
  }
  // 派发 hover 态（直接加类无法触发 :hover，用 CDP 之外的方式：强制伪类不可行，改为读 :hover 规则）
  const hoverRules = []
  for (const sheet of document.styleSheets) {
    let rules
    try { rules = sheet.cssRules } catch { continue }
    for (const r of rules) {
      if (r.selectorText === '.prose a:hover') hoverRules.push(r.style.cssText)
    }
  }
  return { rest, hoverRules }
})()`

const data = await evalJson(probe)
console.log(JSON.stringify(data, null, 2))

// 逐帧采样真实 hover 过渡：用 Input.dispatchMouseEvent 悬停真实链接
await client.send('Input.dispatchMouseEvent', {
  type: 'mouseMoved',
  x: 640,
  y: 200,
})
// 找到第一个链接的屏幕位置，把鼠标挪上去，采样 background-size 动画
const rect = await evalJson(`(() => {
  const el = document.querySelector('.prose p > a')
  if (!el) return null
  const r = el.getBoundingClientRect()
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }
})()`)
if (rect) {
  await client.send('Input.dispatchMouseEvent', {
    type: 'mouseMoved',
    x: rect.x,
    y: rect.y,
  })
  const samples = []
  for (let i = 0; i < 8; i++) {
    const s = await evalJson(`(() => {
      const el = document.querySelector('.prose p > a')
      const hovered = el.matches(':hover')
      const s = getComputedStyle(el)
      return { hovered, bgSize: s.backgroundSize, bgImage: s.backgroundImage.slice(0, 100) }
    })()`)
    samples.push(s)
    await new Promise((r) => setTimeout(r, 40))
  }
  console.log('hover samples:', JSON.stringify(samples, null, 2))
}

chrome.close()
