// Guards for the rules in tokens.css and CLAUDE.md that nothing else would
// catch until someone sees the page. A failure here blocks the deploy
// (`npm run build` runs the tests).

import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ACCENTS, FONTS, PREFS, SIGNALS } from '../app/themeOptions'

const files = (readdirSync('src', { recursive: true }) as string[])
  .map(f => `src/${f.replace(/\\/g, '/')}`)
  .filter(f => /\.(css|tsx?)$/.test(f) && !/\.test\./.test(f))
  .map(path => ({ path, text: strip(readFileSync(path, 'utf8')) }))
const html = readFileSync('index.html', 'utf8')

/** Comments out, line numbers kept. */
function strip(s: string) {
  return s.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).replace(/(^|[\s;{}])\/\/.*$/gm, '$1')
}

function find(re: RegExp, allowed: RegExp) {
  return files.filter(f => !allowed.test(f.path)).flatMap(f =>
    f.text.split('\n').flatMap((line, i) => (re.test(line) ? [`${f.path}:${i + 1} ${line.trim()}`] : [])))
}

describe('style rules', () => {
  it('only the page root, the font picker and Obsession set a font', () => {
    expect(find(/font-family\s*:|fontFamily/, /styles\/(global|fonts)\.css|shell\/shell\.css|features\/obsession\//)).toEqual([])
    const global = files.find(f => f.path === 'src/styles/global.css')!.text
    expect(global.match(/font-family\s*:/g)).toHaveLength(1)
  })

  it('case goes through --caps, tracking through --track', () => {
    expect(find(/(?:transform|Transform)\s*:\s*['"]?uppercase|letter-spacing:\s*\.?\d|letterSpacing:\s*['"`]?\.?\d/, /styles\/tokens\.css|features\/obsession\//)).toEqual([])
  })

  it('colors come from tokens.css', () => {
    expect(find(/#[0-9a-fA-F]{3,8}\b(?!-)|\brgba?\(|\bhsla?\(/, /styles\/tokens\.css/)
      // The QR pair must stay scannable; accent.ts reads the old saved hex.
      .filter(l => !/QR|qr|#a855f7/.test(l))).toEqual([])
  })

  it('every var(--x) is defined somewhere', () => {
    const all = files.map(f => f.text).join('\n')
    const defined = new Set([...all.matchAll(/(--[\w-]+)['"\]]*\s*(?:as string\])?\s*[:,]/g)].map(m => m[1]))
    const used = new Set([...all.matchAll(/var\((--[\w-]+)\s*\)/g)].map(m => m[1]))
    expect([...used].filter(v => !defined.has(v))).toEqual([])
  })
})

describe('index.html pre-paint script', () => {
  const script = html.slice(html.indexOf('<script>') + 8, html.indexOf('</script>'))

  it('is allowed by the CSP hash in vercel.json', () => {
    const hash = createHash('sha256').update(script).digest('base64')
    expect(readFileSync('vercel.json', 'utf8')).toContain(`'sha256-${hash}'`)
  })

  it('knows every accent, signal color and font', () => {
    for (const k of [...ACCENTS, ...SIGNALS, ...FONTS]) expect(script).toContain(`'${k}'`)
    for (const p of Object.values(PREFS)) expect(script).toContain(`'${p.storage}'`)
  })
})
