/**
 * Real DOM checks for the image-folder editor. A tiny React root drives the
 * actual OutputDirField component; jsdom supplies focus, blur and input events.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import React, { act } from 'react'
import { JSDOM } from 'jsdom'

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://127.0.0.1/' })
globalThis.window = dom.window
globalThis.document = dom.window.document
globalThis.Node = dom.window.Node
globalThis.HTMLElement = dom.window.HTMLElement
globalThis.HTMLInputElement = dom.window.HTMLInputElement
globalThis.IS_REACT_ACT_ENVIRONMENT = true
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
delete globalThis.__DSH_DIRECTORY_PICKER__

const { createRoot } = await import('react-dom/client')
const clientSource = readFileSync(fileURLToPath(new URL('../client.js', import.meta.url)), 'utf8')
const labels = {
  browse: '打开文件夹',
  cancel: '取消',
  save: '保存',
  storage: '图片存放位置',
  storagePlaceholder: '默认目录',
  pickFailed: '选择失败',
}
const translate = (key) => labels[key] ?? key

function loadOutputDirField() {
  const loaded = []
  const windowStub = {
    __ModuleLoader__: { load: (entry) => loaded.push(entry) },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() {},
  }
  const require = (id) => (id === 'react' ? React : {})
  new Function('window', 'require', clientSource)(windowStub, require)
  assert.equal(loaded.length, 1)
  const module = loaded[0].factory(require)
  assert.equal(typeof module.lib.OutputDirField, 'function', 'the field component is testable')
  return module.lib.OutputDirField
}

const OutputDirField = loadOutputDirField()
const original = 'D:\\images'

async function mount({ pick } = {}) {
  const outside = document.createElement('button')
  outside.textContent = 'outside'
  const host = document.createElement('div')
  document.body.append(outside, host)
  const root = createRoot(host)
  const calls = { commits: [], errors: [], picks: 0 }
  const workspace = pick === undefined
    ? undefined
    : { pickDirectory: async () => { calls.picks += 1; return pick() } }
  const props = {
    t: translate,
    ctx: { get: (name) => (name === 'uiWorkspace' ? workspace : undefined) },
    value: original,
    disabled: false,
    onCommit: (value) => { calls.commits.push(value) },
    onError: (value) => { calls.errors.push(value) },
  }
  await act(async () => { root.render(React.createElement(OutputDirField, props)) })
  return {
    host,
    outside,
    calls,
    input: () => host.querySelector('input'),
    actions: () => [...host.querySelectorAll('button')],
    async cleanup() {
      await act(async () => { root.unmount() })
      host.remove()
      outside.remove()
    },
  }
}

async function focus(element) {
  await act(async () => { element.focus() })
}

async function type(input, value) {
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
  await act(async () => {
    setValue.call(input, value)
    input.dispatchEvent(new window.Event('input', { bubbles: true }))
  })
}

async function press(button) {
  await act(async () => { button.click() })
}

test('folder actions appear only while the field or its own actions hold focus', async () => {
  const view = await mount()
  try {
    assert.equal(view.input().value, original)
    assert.deepEqual(view.actions(), [], 'idle field shows no buttons')

    await focus(view.input())
    const actions = view.actions()
    assert.deepEqual(actions.map((button) => button.textContent.trim()), ['打开文件夹', '取消', '保存'])

    const browse = actions[0]
    assert.equal(browse.title, '打开文件夹')
    assert.equal(browse.getAttribute('aria-label'), '打开文件夹')
    const icon = browse.querySelector('svg')
    assert.ok(icon, 'browse carries its own vector folder illustration')
    assert.equal(icon.getAttribute('aria-hidden'), 'true')
    assert.equal(icon.getAttribute('viewBox'), '0 0 16 16')
    assert.deepEqual(
      [...icon.querySelectorAll('[fill]')].slice(0, 3).map((shape) => shape.getAttribute('fill')),
      ['#E6A11D', '#FFD45A', '#2E7BE6'],
      'yellow folder layers and blue explorer accent',
    )

    await focus(browse)
    assert.equal(view.actions().length, 3, 'tabbing into an action keeps the group open')
    await focus(view.outside)
    assert.deepEqual(view.actions(), [], 'focus leaving the field group hides all actions')
  } finally {
    await view.cleanup()
  }
})

test('leaving or cancelling restores the saved folder and never commits a draft', async () => {
  const view = await mount()
  try {
    await focus(view.input())
    await type(view.input(), 'D:\\draft')
    await focus(view.outside)
    assert.equal(view.actions().length, 0)
    assert.equal(view.input().value, original)
    assert.deepEqual(view.calls.commits, [])

    await focus(view.input())
    await type(view.input(), 'D:\\another-draft')
    const cancel = view.actions().find((button) => button.textContent.trim() === '取消')
    assert.ok(cancel)
    await press(cancel)
    assert.equal(view.actions().length, 0)
    assert.equal(view.input().value, original)
    assert.deepEqual(view.calls.commits, [])
  } finally {
    await view.cleanup()
  }
})

test('saving commits the trimmed path, hides actions and does not undo the saved text', async () => {
  const view = await mount()
  try {
    await focus(view.input())
    await type(view.input(), '  D:\\new-folder  ')
    const save = view.actions().find((button) => button.textContent.trim() === '保存')
    assert.ok(save)
    await press(save)

    assert.deepEqual(view.calls.commits, ['D:\\new-folder'])
    assert.equal(view.input().value, 'D:\\new-folder', 'the internal blur must not restore the old folder')
    assert.deepEqual(view.actions(), [])
    assert.notEqual(document.activeElement, view.input(), 'saving releases focus')

    await focus(view.input())
    assert.equal(view.actions().length, 3, 'focusing the saved field opens the actions again')
    assert.equal(view.input().value, 'D:\\new-folder')
  } finally {
    await view.cleanup()
  }
})

test('choosing a folder writes the trimmed path once and closes the editor', async () => {
  let chosen = '  D:\\picked-folder  '
  const view = await mount({ pick: () => chosen })
  try {
    await focus(view.input())
    await type(view.input(), 'D:\\draft')
    const browse = view.actions()[0]
    const down = new window.MouseEvent('mousedown', { bubbles: true, cancelable: true })
    await act(async () => { browse.dispatchEvent(down) })
    assert.equal(down.defaultPrevented, true, 'pressing the action keeps input focus during the click')
    await press(browse)
    await act(async () => { await Promise.resolve() })

    assert.equal(view.calls.picks, 1)
    assert.deepEqual(view.calls.commits, ['D:\\picked-folder'])
    assert.equal(view.input().value, 'D:\\picked-folder')
    assert.deepEqual(view.actions(), [])
    assert.deepEqual(view.calls.errors, [])

    chosen = 'D:\\second-pick'
    await focus(view.input())
    await press(view.actions()[0])
    await act(async () => { await Promise.resolve() })
    assert.deepEqual(view.calls.commits, ['D:\\picked-folder', 'D:\\second-pick'])
  } finally {
    await view.cleanup()
  }
})
