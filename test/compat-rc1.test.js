/**
 * rc.1 compatibility contracts that run without importing the Host's peer
 * packages: complete ImageAttachmentRef passthrough and the tool schemas that
 * expose those optional fields to the model.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as wire from '../wire.js'

const hostSource = readFileSync(fileURLToPath(new URL('../index.js', import.meta.url)), 'utf8')

const fullRef = {
  attachmentId: 'att-1',
  mediaType: 'image/png',
  bytes: 12,
  width: 4,
  height: 4,
  name: 'capture.png',
  coordinateSpace: { width: 1440, height: 900 },
  originalDimensions: { width: 8, height: 6 },
}

function loadRefHelpers() {
  const rx = (name) => new RegExp(`function ${name}\\(ref\\) \\{[\\s\\S]*?\\n\\}`)
  const refToImageRef = hostSource.match(rx('refToImageRef'))?.[0]
  const plainRef = hostSource.match(rx('plainRef'))?.[0]
  assert.ok(refToImageRef && plainRef, 'index.js still defines both reference helpers')
  return new Function('AttachmentId', 'imageRefFields', [
    refToImageRef,
    plainRef,
    'return { refToImageRef, plainRef }',
  ].join('\n'))((value) => value, wire.imageRefFields)
}

function loadToolOptions() {
  const source = hostSource.match(/function createLiteTool\(ctx, readActive, readAspect, readOutputDir\) \{[\s\S]*?\n\}\n/)
  assert.ok(source, 'index.js still defines createLiteTool')
  let captured
  const defineTool = (options) => {
    captured = options
    return options
  }
  const factory = new Function(
    'defineTool', 'ASPECTS', 'IMAGE_MEDIA_TYPES', 'imageLiteText', 'refToImageRef', 'runGeneration', 'normalizeRefs',
    `${source[0]}; return createLiteTool`,
  )
  const createLiteTool = factory(
    defineTool,
    { '1:1': { primary: '1024x1024' } },
    ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
    () => 'text',
    (ref) => ref,
    async () => ({}),
    (refs) => ({ refs }),
  )
  createLiteTool({}, () => ({}), () => '1:1', () => '')
  return captured
}

test('imageRefFields copies every rc.1 attachment field and omits absent optional metadata', () => {
  assert.equal(typeof wire.imageRefFields, 'function')
  const out = wire.imageRefFields(fullRef)
  assert.deepEqual(out, fullRef)
  assert.notEqual(out.coordinateSpace, fullRef.coordinateSpace)
  assert.notEqual(out.originalDimensions, fullRef.originalDimensions)
  assert.deepEqual(wire.imageRefFields({
    attachmentId: 'att-2', mediaType: 'image/png', bytes: 1, width: 1, height: 1,
  }), { attachmentId: 'att-2', mediaType: 'image/png', bytes: 1, width: 1, height: 1 })
})

test('Host reference helpers preserve coordinateSpace, originalDimensions and name', () => {
  const { plainRef, refToImageRef } = loadRefHelpers()
  assert.deepEqual(plainRef(fullRef), fullRef)
  assert.deepEqual(refToImageRef(fullRef), fullRef)
})

test('tool input and output schemas both expose complete rc.1 image references', () => {
  const options = loadToolOptions()
  const coordinateSpace = {
    type: 'object',
    additionalProperties: false,
    properties: {
      width: { type: 'integer', required: true },
      height: { type: 'integer', required: true },
    },
  }
  const originalDimensions = coordinateSpace
  const input = options.parameters.referenceImages.items.properties
  assert.deepEqual(input.coordinateSpace, coordinateSpace)
  assert.deepEqual(input.originalDimensions, originalDimensions)
  const output = options.output.schema.properties.images.items.properties
  assert.deepEqual(output.coordinateSpace, coordinateSpace)
  assert.deepEqual(output.originalDimensions, originalDimensions)
})
