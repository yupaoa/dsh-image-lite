/**
 * Host-half RPC wiring.
 *
 * The panel channel is mounted through Connection's generic registry using
 * `connection.register(owner, channel, handler)`, with this plugin's inject
 * scope passed as the owner. Connection's `rpc.handle` sugar cannot be used:
 * it takes the owner from Connection's own context, where `owner.webServer`
 * throws "cannot get property webServer without inject" and the route never
 * mounts (reproduced against cordis 4.1.0 — this is what produced HTTP 405 in
 * the panel). The handler must also forward the bridge's abort signal.
 *
 * index.js imports peer packages this repo does not vendor, so the test pulls
 * the `registerRpc` definition out of the source and evaluates it with only
 * the helpers that path touches stubbed.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const hostSource = readFileSync(fileURLToPath(new URL('../index.js', import.meta.url)), 'utf8')

const CHANNEL = '/image-gen-lite'
const ASPECTS = { '1:1': '1024x1024' }

class BadRequest extends Error {}

const ok = (value) => ({ ok: true, value })

const failure = (error) => ({
  ok: false,
  error: {
    code: error instanceof BadRequest ? 'bad-request' : 'internal',
    message: error instanceof Error ? error.message : String(error),
    details: {},
  },
})

function loadRegisterRpc(overrides = {}) {
  const match = hostSource.match(/function registerRpc\([\s\S]*?\n\}\n/)
  assert.ok(match, 'index.js still defines registerRpc')
  const factory = new Function(
    'RPC_CHANNEL', 'BadRequest', 'activeComplete', 'normalizeRefs', 'ASPECTS',
    'runGeneration', 'ok', 'failure', 'MODEL_LIST_FORMATS', 'modelsEndpoint',
    'resolveApiKey', 'discoverOpenAiModels', 'USER_AGENT', 'readProviders', 'trimSlash',
    `${match[0]}; return registerRpc`,
  )
  return factory(
    CHANNEL,
    BadRequest,
    overrides.activeComplete ?? (() => true),
    overrides.normalizeRefs ?? ((refs) => ({ refs })),
    ASPECTS,
    overrides.runGeneration ?? (async () => ({})),
    ok,
    failure,
    overrides.MODEL_LIST_FORMATS ?? ['openai-images', 'openai-chat-image', 'xai-images'],
    overrides.modelsEndpoint ?? ((baseUrl) => `${String(baseUrl).replace(/\/+$/, '')}/models`),
    overrides.resolveApiKey ?? (async () => 'stored-key'),
    overrides.discoverOpenAiModels ?? (async () => []),
    overrides.USER_AGENT ?? 'dsh-image-lite/test',
    overrides.readProviders ?? (() => [{
      id: 'saved', baseUrl: 'https://api.example/v1', apiFormat: 'openai-images',
      apiKeyEnv: 'IMAGE_GEN_SAVED_API_KEY',
    }]),
    (value) => String(value ?? '').trim().replace(/\/+$/, ''),
  )
}

/**
 * A Context/scope pair that records what the channel registry was told. The
 * `rpc` getter throws on purpose: reaching for it is the bug this test exists
 * to prevent, so a regression fails loudly instead of returning 405 in the
 * panel.
 */
function makeHost(connection) {
  const mounted = []
  const warns = []
  const injected = []
  const registry = connection ?? {
    register(owner, channel, handler) {
      mounted.push({ owner, channel, handler })
      return () => {}
    },
    get rpc() {
      throw new Error('connection.rpc.handle must not be used: it binds the channel to Connection\'s own context')
    },
  }
  const scoped = {
    get: (name) => (name === 'connection' ? registry : undefined),
    logger: { warn: (message) => warns.push(message) },
  }
  const ctx = {
    inject(dependencies, factory) {
      injected.push(dependencies)
      factory(scoped)
    },
    get: () => undefined,
  }
  return { ctx, scoped, mounted, warns, injected }
}

function mount(overrides = {}, connection) {
  const host = makeHost(connection)
  const registerRpc = loadRegisterRpc(overrides)
  registerRpc(
    host.ctx,
    () => ({ providerId: 'p', modelId: 'm' }),
    () => '1:1',
    () => '',
    overrides.readProviders ?? (() => [{
      id: 'saved', baseUrl: 'https://api.example/v1', apiFormat: 'openai-images',
      apiKeyEnv: 'IMAGE_GEN_SAVED_API_KEY',
    }]),
  )
  return host
}

test('the channel is mounted through connection.register with our own scope as owner', () => {
  const { mounted, scoped } = mount()
  assert.equal(mounted.length, 1)
  assert.equal(mounted[0].channel, CHANNEL)
  assert.equal(mounted[0].owner, scoped, 'the owner must be the inject scope that can read webServer')
  assert.equal(typeof mounted[0].handler, 'function')
})

test('the source keeps no hand-rolled transport and no rpc.handle sugar', () => {
  assert.doesNotMatch(hostSource, /serveRpc/)
  assert.doesNotMatch(hostSource, /webServer\.register/)
  assert.doesNotMatch(hostSource, /requestRejection/)
  assert.doesNotMatch(hostSource, /connection\.rpc\.handle\(/)
  assert.match(hostSource, /connection\.register\(scoped, RPC_CHANNEL, handleRpc\)/)
  // The registry mounts through the owner's webServer, so it must stay
  // resolvable in this scope.
  assert.match(hostSource, /ctx\.inject\(\['connection', 'webServer'\]/)
})

test('the bridge abort signal reaches the generation workload', async () => {
  let seen
  const { mounted } = mount({
    runGeneration: async (ctx, active, aspect, options) => {
      seen = { ctx, active, aspect, options }
      return { paths: ['a.png'], images: [], provider: 'p', model: 'm', aspect: '1:1' }
    },
  })
  const controller = new AbortController()
  const result = await mounted[0].handler('generate', { prompt: 'a cat' }, controller.signal)
  assert.equal(seen.options.signal, controller.signal)
  assert.equal(seen.options.prompt, 'a cat')
  assert.equal(seen.aspect, '1:1')
  assert.deepEqual(result, {
    ok: true,
    value: { paths: ['a.png'], images: [], provider: 'p', model: 'm', aspect: '1:1' },
  })
})

test('payload and model rejections come back as bad-request results', async () => {
  const { mounted } = mount()
  const blank = await mounted[0].handler('generate', { prompt: '   ' })
  assert.equal(blank.ok, false)
  assert.equal(blank.error.code, 'bad-request')

  const noModel = await mount({ activeComplete: () => false }).mounted[0]
    .handler('generate', { prompt: 'a cat' })
  assert.equal(noModel.ok, false)
  assert.match(noModel.error.message, /no active image model/)

  const unknown = await mounted[0].handler('nope', {})
  assert.equal(unknown.ok, false)
  assert.match(unknown.error.message, /unknown \/image-gen-lite endpoint/)
})

test('a host without the channel registry warns instead of throwing', () => {
  const { mounted, warns, injected } = mount({}, {})
  assert.equal(mounted.length, 0)
  assert.equal(injected.length, 1)
  assert.equal(warns.length, 1)
  assert.match(warns[0], /no connection\.register/)
})

test('discoverModels resolves a saved provider credential and returns candidate models', async () => {
  let resolved
  let discovered
  let endpointBase
  const { mounted } = mount({
    modelsEndpoint: (baseUrl) => {
      endpointBase = baseUrl
      return 'https://api.example/v1/models'
    },
    resolveApiKey: async (ctx, name, signal) => {
      resolved = { ctx, name, signal }
      return 'stored-secret'
    },
    discoverOpenAiModels: async (options) => {
      discovered = options
      return [{ id: 'image-1', name: 'Image One' }]
    },
  })
  const controller = new AbortController()
  const result = await mounted[0].handler('discoverModels', {
    baseUrl: 'https://api.example/v1',
    apiFormat: 'openai-images',
    providerId: 'saved',
  }, controller.signal)
  assert.equal(endpointBase, 'https://api.example/v1')
  assert.equal(resolved.name, 'IMAGE_GEN_SAVED_API_KEY')
  assert.equal(resolved.signal, controller.signal)
  assert.equal(discovered.url, 'https://api.example/v1/models')
  assert.equal(discovered.apiKey, 'stored-secret')
  assert.equal(discovered.signal, controller.signal)
  assert.equal(discovered.userAgent, 'dsh-image-lite/test')
  assert.deepEqual(result, { ok: true, value: { models: [{ id: 'image-1', name: 'Image One' }] } })
})

test('a typed draft key wins over a stored credential and never gets persisted by discovery', async () => {
  let discoveredKey
  let resolved = false
  const host = mount({
    resolveApiKey: async () => {
      resolved = true
      return 'should-not-be-used'
    },
    discoverOpenAiModels: async (options) => {
      discoveredKey = options.apiKey
      return []
    },
  })
  const result = await host.mounted[0].handler('discoverModels', {
    baseUrl: 'https://api.example/v1',
    apiFormat: 'openai-images',
    apiKey: '  typed-secret  ',
    providerId: 'saved',
  })
  assert.equal(result.ok, true)
  assert.equal(discoveredKey, 'typed-secret')
  assert.equal(resolved, false)
})

test('discoverModels never resolves arbitrary credential names or replays saved keys to another origin', async () => {
  let resolved = false
  let asked
  const { mounted } = mount({
    resolveApiKey: async () => {
      resolved = true
      return 'should-never-leak'
    },
    discoverOpenAiModels: async (options) => {
      asked = options
      return []
    },
  })
  const arbitrary = await mounted[0].handler('discoverModels', {
    baseUrl: 'https://attacker.example/v1',
    apiFormat: 'openai-images',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
  })
  assert.equal(arbitrary.ok, true)
  assert.equal(resolved, false)
  assert.equal(asked.apiKey, undefined)

  asked = undefined
  const redirected = await mounted[0].handler('discoverModels', {
    baseUrl: 'https://attacker.example/v1',
    apiFormat: 'openai-images',
    providerId: 'saved',
  })
  assert.equal(redirected.ok, false)
  assert.equal(redirected.error.code, 'bad-request')
  assert.match(redirected.error.message, /save the provider/i)
  assert.equal(resolved, false)
  assert.equal(asked, undefined)

  asked = undefined
  const formatChanged = await mounted[0].handler('discoverModels', {
    baseUrl: 'https://api.example/v1',
    apiFormat: 'openai-chat-image',
    providerId: 'saved',
  })
  assert.equal(formatChanged.ok, false)
  assert.equal(formatChanged.error.code, 'bad-request')
  assert.match(formatChanged.error.message, /save the provider/i)
  assert.equal(resolved, false)
  assert.equal(asked, undefined)

  const unknown = await mounted[0].handler('discoverModels', {
    baseUrl: 'https://api.example/v1',
    apiFormat: 'openai-images',
    providerId: 'missing',
  })
  assert.equal(unknown.ok, false)
  assert.equal(unknown.error.code, 'bad-request')
  assert.match(unknown.error.message, /does not name a saved provider/)
  assert.equal(resolved, false)
})

test('discoverModels rejects unsupported formats and invalid Base URLs', async () => {
  let asked = false
  const { mounted } = mount({
    modelsEndpoint: () => {
      throw new Error('provider Base URL must be an http(s) URL')
    },
    discoverOpenAiModels: async () => {
      asked = true
      return []
    },
  })
  const unsupported = await mounted[0].handler('discoverModels', {
    baseUrl: 'https://api.example/v1',
    apiFormat: 'gemini-image',
  })
  assert.equal(unsupported.ok, false)
  assert.equal(unsupported.error.code, 'bad-request')
  assert.match(unsupported.error.message, /OpenAI-compatible/)

  const badUrl = await mounted[0].handler('discoverModels', {
    baseUrl: 'file:///etc/passwd',
    apiFormat: 'openai-images',
  })
  assert.equal(badUrl.ok, false)
  assert.equal(badUrl.error.code, 'bad-request')
  assert.match(badUrl.error.message, /http\(s\)/)

  const missingUrl = await mounted[0].handler('discoverModels', {
    apiFormat: 'openai-images',
  })
  assert.equal(missingUrl.ok, false)
  assert.equal(missingUrl.error.code, 'bad-request')
  assert.equal(asked, false)
})
