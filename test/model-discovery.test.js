/**
 * Provider model discovery: URL building, response normalization, and the
 * authenticated GET /models request. These helpers live in wire.js so they can
 * be exercised without the DSH host runtime.
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import {
  MODEL_LIST_FORMATS,
  modelsEndpoint,
  parseModelsPayload,
  discoverOpenAiModels,
  HttpStatusError,
} from '../wire.js'

test('only OpenAI-compatible formats offer model discovery', () => {
  assert.deepEqual(MODEL_LIST_FORMATS, ['openai-images', 'openai-chat-image', 'xai-images'])
})

test('modelsEndpoint appends /models once and accepts only http(s) URLs', () => {
  assert.equal(modelsEndpoint('https://api.example/v1'), 'https://api.example/v1/models')
  assert.equal(modelsEndpoint('https://api.example/v1/'), 'https://api.example/v1/models')
  assert.equal(modelsEndpoint('https://api.example/v1/models'), 'https://api.example/v1/models')
  assert.equal(modelsEndpoint('http://localhost:8080/v1'), 'http://localhost:8080/v1/models')
  assert.throws(() => modelsEndpoint(''), /Base URL/)
  assert.throws(() => modelsEndpoint('file:///etc/passwd'), /http/)
  assert.throws(() => modelsEndpoint('not a url'), /http/)
})

test('parseModelsPayload accepts OpenAI data, a models array, strings, and dedupes ids', () => {
  assert.deepEqual(parseModelsPayload({
    object: 'list',
    data: [
      { id: 'image-2', name: 'Image Two' },
      { id: 'image-1' },
      { id: 'image-2', name: 'Duplicate' },
      { id: '  image-3  ', display_name: 'Image Three' },
      { name: 'missing-id' },
      null,
    ],
  }), [
    { id: 'image-2', name: 'Image Two' },
    { id: 'image-1', name: 'image-1' },
    { id: 'image-3', name: 'Image Three' },
  ])
  assert.deepEqual(parseModelsPayload({ models: ['alpha', { id: 'beta' }] }), [
    { id: 'alpha', name: 'alpha' },
    { id: 'beta', name: 'beta' },
  ])
  assert.deepEqual(parseModelsPayload([{ id: 'wrapped' }]), [{ id: 'wrapped', name: 'wrapped' }])
  assert.throws(() => parseModelsPayload({ data: 'nope' }), /unsupported shape/)
  assert.deepEqual(parseModelsPayload({ data: [] }), [])
})

test('discoverOpenAiModels sends the draft key to GET /models without redirects', async () => {
  let seen
  const controller = new AbortController()
  const answer = await discoverOpenAiModels({
    url: 'https://api.example/v1/models',
    apiKey: 'sk-test-secret',
    signal: controller.signal,
    fetchImpl: async (url, init) => {
      seen = { url, init }
      return new Response(JSON.stringify({ data: [{ id: 'm1', name: 'Model One' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    },
  })
  assert.deepEqual(answer, [{ id: 'm1', name: 'Model One' }])
  assert.equal(seen.url, 'https://api.example/v1/models')
  assert.equal(seen.init.method, 'GET')
  assert.equal(seen.init.redirect, 'error')
  assert.equal(seen.init.signal, controller.signal)
  assert.equal(seen.init.headers.authorization, 'Bearer sk-test-secret')
  assert.equal(seen.init.headers.accept, 'application/json')
  assert.match(seen.init.headers['user-agent'], /^dsh-image-lite\//)
})

test('discoverOpenAiModels omits Authorization when no key is supplied', async () => {
  let seen
  await discoverOpenAiModels({
    url: 'http://localhost:8080/v1/models',
    fetchImpl: async (_url, init) => {
      seen = init
      return new Response(JSON.stringify({ models: [{ id: 'local' }] }), { status: 200 })
    },
  })
  assert.equal(seen.headers.authorization, undefined)
})

test('discoverOpenAiModels surfaces gateway errors and rejects malformed JSON', async () => {
  await assert.rejects(
    discoverOpenAiModels({
      url: 'https://api.example/v1/models',
      fetchImpl: async () => new Response(JSON.stringify({ error: { message: 'invalid key' } }), { status: 401 }),
    }),
    (error) => {
      assert.ok(error instanceof HttpStatusError)
      assert.equal(error.status, 401)
      assert.match(error.message, /HTTP 401/)
      assert.match(error.message, /invalid key/)
      return true
    },
  )
  await assert.rejects(
    discoverOpenAiModels({
      url: 'https://api.example/v1/models',
      fetchImpl: async () => new Response('<html>not json</html>', { status: 200 }),
    }),
    /valid JSON/,
  )
  await assert.rejects(
    discoverOpenAiModels({
      url: 'https://api.example/v1/models',
      fetchImpl: async () => new Response('<html>Unauthorized</html>', { status: 401 }),
    }),
    (error) => {
      assert.ok(error instanceof HttpStatusError)
      assert.equal(error.status, 401)
      assert.match(error.message, /HTTP 401/)
      assert.match(error.message, /Unauthorized/)
      return true
    },
  )
  await assert.rejects(
    discoverOpenAiModels({
      url: 'https://api.example/v1/models',
      fetchImpl: async () => new Response(JSON.stringify({ data: 'nope' }), { status: 200 }),
    }),
    /unsupported shape/,
  )
})
