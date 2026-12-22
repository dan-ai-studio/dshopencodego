import { gunzipSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { GZIP_FAST_LEVEL_BYTES, GZIP_MIN_BYTES, gzipRequestInit, isOfficialOpenCodeHost } from '../src/request-encoding.ts'

describe('isOfficialOpenCodeHost', () => {
  it('accepts only HTTPS OpenCode hosts', () => {
    expect(isOfficialOpenCodeHost('https://opencode.ai/inference/go/v1')).toBe(true)
    expect(isOfficialOpenCodeHost('https://dev.opencode.ai/inference/go/v1')).toBe(true)
    expect(isOfficialOpenCodeHost('http://opencode.ai/inference/go/v1')).toBe(false)
    expect(isOfficialOpenCodeHost('https://opencode.ai.evil.example/v1')).toBe(false)
    expect(isOfficialOpenCodeHost('http://127.0.0.1:8787/v1')).toBe(false)
    expect(isOfficialOpenCodeHost('not a url')).toBe(false)
  })
})

describe('gzipRequestInit', () => {
  it('compresses an eligible JSON body and marks the content encoding', async () => {
    const body = JSON.stringify({ messages: [{ role: 'user', content: 'x'.repeat(GZIP_MIN_BYTES) }] })
    const init = await gzipRequestInit({
      method: 'POST',
      body,
      headers: { 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(body)) },
    })
    expect(init).not.toBeUndefined()
    expect(init?.body).toBeInstanceOf(Uint8Array)
    expect(new Headers(init?.headers).get('content-encoding')).toBe('gzip')
    expect(new Headers(init?.headers).get('content-length')).toBeNull()
    expect(gunzipSync(init?.body as Uint8Array).toString('utf8')).toBe(body)
  })

  it('leaves small, already-encoded, absent, and streaming bodies untouched', async () => {
    const small = { method: 'POST', body: '{"ping":true}', headers: { 'content-type': 'application/json' } }
    expect(await gzipRequestInit(small)).toBe(small)
    expect(await gzipRequestInit(undefined)).toBeUndefined()
    const encoded = { method: 'POST', body: 'x'.repeat(GZIP_MIN_BYTES), headers: { 'content-encoding': 'br' } }
    expect(await gzipRequestInit(encoded)).toBe(encoded)
    const stream = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(GZIP_MIN_BYTES)); controller.close() } })
    const streaming = { method: 'POST', body: stream, duplex: 'half' } as RequestInit
    expect(await gzipRequestInit(streaming)).toBe(streaming)
  })

  it('still round-trips a body past the fast-level threshold', async () => {
    // Repetitive text: the level only changes CPU and ratio, never content.
    const body = 'a'.repeat(GZIP_FAST_LEVEL_BYTES + 1)
    const init = await gzipRequestInit({ method: 'POST', body })
    expect(gunzipSync(init?.body as Uint8Array).toString('utf8')).toBe(body)
  })
})
