/**
 * Display-metadata manifest test: the plugin row's icon and the title and
 * description Plugin Manager reads without activating the plugin.
 *
 * Sources are DSH's own shipped specs (app.asar, `@deepseek-ai/dsh-agent-preset/
 * skills/dsh-doc/references/`): `host-plugin.md` §"Display metadata, detail
 * document, and icon" for the manifest contract and `artwork.md` for what the
 * drawing may contain.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const path = (relative) => fileURLToPath(new URL(relative, root))
const read = (relative) => readFileSync(path(relative), 'utf8')
const manifest = JSON.parse(read('package.json'))

test('icon: declared at the package root, exported, packaged and drawable', () => {
  // A package-root plugin may declare a top-level `icon`, which takes priority
  // over the `./icon` export; declare both so either resolution finds it.
  assert.equal(manifest.icon, './assets/icon.svg')
  assert.equal(manifest.exports['./icon'], './assets/icon.svg')
  assert.ok(manifest.files.includes('assets/icon.svg'))

  const svg = read('assets/icon.svg')
  assert.ok(statSync(path('assets/icon.svg')).size <= 256 * 1024, 'icons are limited to 256 KiB')
  assert.match(svg, /width="36" height="36" viewBox="0 0 36 36"/)
  // artwork.md: one self-contained drawing; the panel draws the tile around it.
  for (const forbidden of ['<script', '<style', '<image', '<text', 'foreignObject']) {
    assert.ok(!svg.includes(forbidden), `icon must stay self-contained: ${forbidden}`)
  }
  assert.ok(!/url\(\s*'?https?:/.test(svg), 'icon must not reference outside resources')
  // No tile or background: nothing paints the whole 36x36 canvas.
  assert.ok(!/<rect[^>]*width="36"[^>]*height="36"/.test(svg), 'Plugin Manager draws the tile')
})

test('locales: meta.title and meta.description in every shipped language', () => {
  assert.equal(manifest.exports['./locale/*.json'], './locale/*.json')
  assert.ok(manifest.files.includes('locale/*.json'))
  for (const language of ['en', 'zh']) {
    const { meta } = JSON.parse(read(`locale/${language}.json`))
    assert.equal(typeof meta.title, 'string', `${language}: meta.title`)
    assert.ok(meta.title.trim().length > 0, `${language}: meta.title is not empty`)
    assert.equal(typeof meta.description, 'string', `${language}: meta.description`)
    assert.ok(meta.description.trim().length > 0, `${language}: meta.description is not empty`)
  }
})

test('English plugin metadata contains no untranslated Chinese copy', () => {
  const { meta } = JSON.parse(read('locale/en.json'))
  for (const field of ['title', 'description']) {
    assert.doesNotMatch(
      meta[field],
      /[\u3400-\u9fff\uf900-\ufaff]/,
      `en: meta.${field} must not leak Chinese text`,
    )
  }
})

test('details: every shipped locale points to its own single-image document', () => {
  const expected = {
    en: { detail: 'docs/DETAIL.md', image: 'preview.svg' },
    zh: { detail: 'docs/DETAIL.zh.md', image: 'preview.zh.svg' },
  }
  const altTexts = new Set()

  for (const [language, want] of Object.entries(expected)) {
    const { meta } = JSON.parse(read(`locale/${language}.json`))
    assert.equal(meta.detail, want.detail, `${language}: meta.detail`)
    assert.ok(manifest.files.includes(meta.detail), `${language}: detail document is packaged`)

    // Plugin Manager renders meta.detail instead of README. Each localized
    // document is exactly one image line, so the page stays a feature card
    // rather than falling back to a wall of installation instructions.
    const lines = read(meta.detail).trim().split(/\r?\n/)
    assert.equal(lines.length, 1, `${language}: detail document contains only the image`)
    const match = lines[0].match(/^!\[([^\]]+)\]\(([^)]+)\)$/)
    assert.ok(match, `${language}: detail document is a Markdown image`)
    assert.ok(match[1].trim().length > 0, `${language}: image has localized alternative text`)
    assert.equal(match[2], want.image, `${language}: localized image filename`)
    assert.ok(manifest.files.includes(`docs/${want.image}`), `${language}: preview image is packaged`)
    altTexts.add(match[1])
  }

  assert.equal(altTexts.size, 2, 'locale variants should not reuse the same alternative text')
})

test('detail images: self-contained 640x360 SVG cards for Chinese and English', () => {
  const images = ['docs/preview.svg', 'docs/preview.zh.svg']
  for (const relative of images) {
    assert.ok(existsSync(path(relative)), `${relative} exists`)
    const svg = read(relative)
    const opening = svg.match(/<svg\b[^>]*>/)?.[0]
    assert.ok(opening, `${relative}: has an svg root`)
    for (const dimension of ['width="640"', 'height="360"', 'viewBox="0 0 640 360"']) {
      assert.ok(opening.includes(dimension), `${relative}: ${dimension}`)
    }
    // dsh-doc plugin-details.md: portable feature art contains only its own
    // vector geometry; lettering is outlined so missing fonts cannot change it.
    for (const forbidden of ['<script', '<style', '<image', '<text', 'foreignObject']) {
      assert.ok(!svg.includes(forbidden), `${relative}: must stay self-contained (${forbidden})`)
    }
    assert.doesNotMatch(svg, /\son[a-z]+\s*=/i, `${relative}: no event handlers`)
    assert.doesNotMatch(svg, /(?:href|src)=["'](?:https?:|data:|\/\/)/i, `${relative}: no external resources`)
    assert.ok(Buffer.byteLength(svg) <= 1024 * 1024, `${relative}: within the 1 MiB target`)
  }
  assert.notEqual(read(images[0]), read(images[1]), 'English and Chinese artwork are localized variants')
})

test('user agent: the version sent upstream tracks the package version', () => {
  // The UA is a literal because index.js cannot read its own package.json
  // without a JSON import attribute; this keeps the bump honest.
  const match = read('index.js').match(/const USER_AGENT = 'dsh-image-lite\/([^']+)'/)
  assert.ok(match, 'index.js declares USER_AGENT')
  assert.equal(match[1], manifest.version, 'USER_AGENT must match package.json version')
})

test('support window targets the DSH 0.4 rc line and tests run on the same dependencies', () => {
  assert.equal(manifest.engines.dsh, '>=0.4.0-rc.1 <0.5.0-0')
  const dshPeers = [
    '@deepseek-ai/dsh-attachment',
    '@deepseek-ai/dsh-credentials',
    '@deepseek-ai/dsh-system-prompt',
    '@deepseek-ai/dsh-tools',
  ]
  for (const name of dshPeers) {
    assert.equal(manifest.peerDependencies[name], '>=0.4.0-rc.1', `${name}: peer floor follows the 0.4 rc line`)
    assert.equal(manifest.devDependencies[name], '^0.4.0-rc.1', `${name}: tests use the rc.1 host generation`)
  }
  assert.equal(manifest.peerDependencies['@deepseek-ai/cordis'], '^4.0.0')
  assert.equal(manifest.devDependencies['@deepseek-ai/cordis'], '^4.3.0')
  assert.equal(manifest.peerDependencies['@deepseek-ai/schemastery'], '^3.18.1')
  assert.equal(manifest.devDependencies['@deepseek-ai/schemastery'], '^3.21.0')
})
