/**
 * Regressions for the native select pickers and their hot-reloaded stylesheet.
 * The wallpaper engine's approach is deliberate: keep the OS-owned dropdown
 * and make its document background/ink explicit, rather than reimplementing
 * listbox behaviour in React.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: 'http://127.0.0.1/' })
globalThis.document = dom.window.document
globalThis.window = dom.window
const clientSource = readFileSync(fileURLToPath(new URL('../client.js', import.meta.url)), 'utf8')
const STYLE_SELECTOR = 'style[data-plugin-css="dsh-image-lite-panel"]'

function loadLib() {
  const loaded = []
  const react = new Proxy({}, {
    get(_target, prop) {
      if (prop === 'Fragment') return 'Fragment'
      if (['createElement', 'useState', 'useEffect', 'useCallback', 'useMemo', 'useRef'].includes(prop)) {
        return () => undefined
      }
      return undefined
    },
  })
  const windowStub = {
    __ModuleLoader__: { load: (entry) => loaded.push(entry) },
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
  }
  const require = (id) => (id === 'react' ? react : {})
  new Function('window', 'require', clientSource)(windowStub, require)
  assert.equal(loaded.length, 1)
  return loaded[0].factory(require).lib
}

const { ensurePanelCss } = loadLib()

test('panel CSS refreshes the existing tagged sheet instead of keeping stale rules after hot reload', () => {
  document.head.innerHTML = `<style data-plugin="dsh-image-lite" data-plugin-css="dsh-image-lite-panel">.stale-select-rule{display:none}</style>`
  ensurePanelCss()
  ensurePanelCss()

  const tags = [...document.querySelectorAll(STYLE_SELECTOR)]
  assert.equal(tags.length, 1, 'hot reload reuses one stylesheet element')
  assert.doesNotMatch(tags[0].textContent, /stale-select-rule/, 'old rules are replaced, not left in place')
  assert.match(tags[0].textContent, /\.dsh-igl-select\{/, 'the current picker rules are present')

  document.head.innerHTML = ''
  ensurePanelCss()
  assert.equal(document.querySelectorAll(STYLE_SELECTOR).length, 1, 'a fresh page still gets the sheet')
})

test('panel CSS is disposable, so plugin unload does not leave a stylesheet behind', () => {
  document.head.innerHTML = ''
  const dispose = ensurePanelCss()
  assert.equal(typeof dispose, 'function')
  assert.equal(document.querySelectorAll(STYLE_SELECTOR).length, 1)
  dispose()
  assert.equal(document.querySelectorAll(STYLE_SELECTOR).length, 0)
  dispose()
  assert.equal(document.querySelectorAll(STYLE_SELECTOR).length, 0, 'cleanup is idempotent')
})

test('rc.1 focus styling uses the current public tokens instead of retired aliases', () => {
  assert.doesNotMatch(clientSource, /--dsw-alias-state-focus-border/)
  assert.doesNotMatch(clientSource, /--dsw-alias-interactive-bg-selected/)
  assert.match(clientSource, /--dsw-focus-ring-width/)
  assert.match(clientSource, /--dsw-focus-ring-color/)
  assert.match(clientSource, /--dsw-alias-state-business-primary/)
  assert.match(clientSource, /\.dsh-igl-input:focus-visible\{[^}]*outline:/)
  assert.match(clientSource, /ctx\.effect\(\(\) => ensurePanelCss\(\), ['"]dsh-image-lite: panel styles['"]\)/)
})

test('native select and option rows use an opaque theme surface and do not change background on hover', () => {
  ensurePanelCss()
  const css = document.querySelector(STYLE_SELECTOR).textContent
  const select = css.match(/\.dsh-igl-select\{([^}]+)\}/)
  const option = css.match(/\.dsh-igl-select option\{([^}]+)\}/)
  const hover = css.match(/\.dsh-igl-select:hover:not\(:disabled\)\{([^}]+)\}/)
  const dark = css.match(/body\[data-ds-dark-theme\] \.dsh-igl-select\{([^}]+)\}/)
  assert.ok(select, 'select rule is present')
  assert.ok(option, 'option rule is present')
  assert.ok(hover, 'hover rule is present')
  assert.ok(dark, 'dark-theme surface override is present')
  assert.match(select[1], /--dsh-igl-surface:var\(--dsw-static-neutral-bluish-00,#ffffff\)/)
  assert.match(select[1], /background-color:var\(--dsh-igl-surface\)/)
  assert.match(select[1], /color:var\(--dsw-alias-label-primary,/)
  assert.match(option[1], /background-color:var\(--dsh-igl-surface\)/)
  assert.match(option[1], /color:var\(--dsw-alias-label-primary,/)
  assert.match(dark[1], /--dsh-igl-surface:var\(--dsw-static-neutral-bluish-875,#1e1f26\)/)
  assert.doesNotMatch(hover[1], /background/, 'leaving the pointer must not turn the control grey')
  assert.doesNotMatch(select[1], /transition:[^;}]*background/)
  assert.doesNotMatch(select[1], /background(?:-color)?:\s*transparent/, 'the popup must not fall back to a light canvas')
})

test('all five pickers are native selects again; no custom combobox widgets remain', () => {
  assert.equal((clientSource.match(/React\.createElement\('select'/g) ?? []).length, 5)
  assert.equal((clientSource.match(/className: 'dsh-igl-select'/g) ?? []).length, 5)
  assert.doesNotMatch(clientSource, /LiteSelect|AspectPicker|modelPickerOptions|role: 'combobox'/)
})
