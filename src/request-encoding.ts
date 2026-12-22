/**
 * Optional gzip transport for inference request bodies.
 *
 * OpenCode enables gzip for `opencode-go` requests to its own HTTPS hosts.
 * Compression is a bandwidth optimisation, never a correctness requirement:
 * only sufficiently large in-memory bodies are compressed, failures fall back
 * to plain JSON, and custom gateways keep the plain transport they expect.
 *
 * @module @dan-ai-studio/dshopencodego/request-encoding
 */

import { gzip } from 'node:zlib'
import { promisify } from 'node:util'

const compress = promisify(gzip)

/** Minimum body size worth the gzip framing overhead. */
export const GZIP_MIN_BYTES = 1024

/**
 * Above this size gzip runs at its fastest level.
 *
 * Compression for a multi-megabyte turn is bandwidth, not ratio: the default
 * level spends far more CPU for a few percent, and OpenCode makes the same
 * trade (level 1 past 2 MiB) so large multimodal payloads do not stall
 * concurrent work.
 */
export const GZIP_FAST_LEVEL_BYTES = 2 * 1024 * 1024

/** Whether a configured gateway belongs to OpenCode's official HTTPS hosts. */
export function isOfficialOpenCodeHost(baseURL: string): boolean {
  let url: URL
  try {
    url = new URL(baseURL)
  } catch {
    return false
  }
  if (url.protocol !== 'https:') return false
  const host = url.hostname.toLowerCase()
  return host === 'opencode.ai' || host.endsWith('.opencode.ai')
}

function bodyBuffer(body: RequestInit['body']): Buffer | undefined {
  if (typeof body === 'string') return Buffer.from(body, 'utf8')
  if (body instanceof ArrayBuffer) return Buffer.from(body)
  if (ArrayBuffer.isView(body)) return Buffer.from(body.buffer, body.byteOffset, body.byteLength)
  return undefined
}

/**
 * Compress one request body when eligible, otherwise return the original init.
 * @param init - the fetch init prepared by pi-ai.
 * @returns a new init with `content-encoding: gzip`, or the original init.
 */
export async function gzipRequestInit(init: RequestInit | undefined): Promise<RequestInit | undefined> {
  if (init === undefined) return init
  const headers = new Headers(init.headers)
  if (headers.has('content-encoding')) return init
  const raw = bodyBuffer(init.body)
  if (raw === undefined || raw.byteLength < GZIP_MIN_BYTES) return init
  try {
    const packed = await compress(raw, raw.byteLength > GZIP_FAST_LEVEL_BYTES ? { level: 1 } : {})
    headers.set('content-encoding', 'gzip')
    headers.delete('content-length')
    return { ...init, headers, body: packed }
  } catch {
    // Optimisation only: a zlib failure sends the original plain body.
    return init
  }
}
