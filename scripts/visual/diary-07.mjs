/**
 * 0.7 日记试点（通栏引用 + 首字下沉）视觉抽查
 * 用法：FOLIO_BASE_URL=http://127.0.0.1:3000 node scripts/visual/diary-07.mjs
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launchChrome, navigate, openPage, preparePage, screenshot, settle } from './cdp.mjs'

const OUT = join(process.env.TEMP ?? '.', 'folio-markdown-07')
mkdirSync(OUT, { recursive: true })
const BASE = process.env.FOLIO_BASE_URL ?? 'http://127.0.0.1:3000'

const chrome = await launchChrome({ port: 9489 })
const client = await openPage(chrome.port)

await preparePage(client, { width: 1280, height: 900, theme: 'light' })
await navigate(client, `${BASE}/notes`)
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

// 找一篇日记进详情页
const noteHref = await evalJson(`(() => {
  const a = document.querySelector('a[href^="/notes/"]:not([href="/notes/list"]):not([href="/notes"])')
  return a ? a.getAttribute('href') : null
})()`)
console.log('note:', noteHref)

let result = { noteHref }
if (noteHref) {
  await navigate(client, `${BASE}${noteHref}`)
  await settle(client, { extraDelay: 1000 })

  result.prose = await evalJson(`(() => {
    const prose = document.querySelector('.prose--diary')
    if (!prose) return { variant: false }
    const bq = prose.querySelector(':scope > blockquote')
    const firstP = prose.querySelector(':scope > p:first-child')
    const fl = firstP ? getComputedStyle(firstP, '::first-letter') : null
    return {
      variant: true,
      blockquote: bq
        ? {
            marginInlineStart: getComputedStyle(bq).marginInlineStart,
            borderLeft: getComputedStyle(bq).borderLeftWidth,
            background: getComputedStyle(bq).backgroundColor,
          }
        : null,
      firstLetter: fl ? { float: fl.float, fontSize: fl.fontSize, fontFamily: fl.fontFamily.split(',')[0] } : null,
    }
  })()`)

  const shot = join(OUT, 'diary-pilot.png')
  await evalJson(`document.querySelector('.prose--diary')?.scrollIntoView()`)
  await settle(client, { extraDelay: 300 })
  writeFileSync(shot, Buffer.from(await screenshot(client), 'base64'))
  result.shot = shot
}

console.log(JSON.stringify(result, null, 2))
await chrome.proc?.kill?.()
