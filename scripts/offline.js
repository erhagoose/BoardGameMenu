// Use the same UI and scoring logic in a self-contained file with no server or external assets.
import { readFileSync, writeFileSync } from 'node:fs'
const read = (file) => readFileSync('dist/' + file, 'utf8')
const template = read('index.html')
const css = read(template.match(/href="\/(assets\/[^"]+\.css)"/)[1])
const code = read(template.match(/src="\/(assets\/[^"]+\.js)"/)[1])
const art = readFileSync('public/night.webp').toString('base64')
const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>半日闲 · 计分板</title>
<style>:root{--score-art:url(data:image/webp;base64,${art})}${css.replaceAll('url(/night.webp)', 'var(--score-art)')}</style></head>
<body style="margin:0;background:#faf9f6"><div id="root"></div><script type="module">${code.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
writeFileSync('dist/score-offline.html', html)
