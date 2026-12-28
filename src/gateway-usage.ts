/**
 * Gateway-reported cost and allowance telemetry.
 *
 * OpenCode adds `usage.opencode` and `usage.cost` to the final usage-bearing
 * event of every protocol. pi-ai maps the standard token counters and ignores
 * these extension fields, so the adapter observes a clone of the response
 * stream without changing what pi-ai reads. The values are optional: older
 * gateways and custom proxies simply report none.
 *
 * @module @dan-ai-studio/dshopencodego/gateway-usage
 */

/** Authoritative billing facts carried by one final gateway usage event. */
export interface GatewayTelemetry {
  /** USD charged to balance (0 for Go usage covered by the plan). */
  readonly costUsd?: number
  /** True when `costUsd` is an estimate at list price, not an amount charged. */
  readonly estimated?: boolean
  /** USD at the model's list price, including peak/long-context pricing. */
  readonly listCostUsd?: number
  /** USD this request counted toward Go usage limits. */
  readonly allowanceUsd?: number
  /** `free`, `balance`, `go`, `go-plus`, `go-teams`, or `byok`. */
  readonly billingSource?: string
  /** Tokens the gateway actually billed, when it reports them. */
  readonly billedTokens?: {
    readonly input: number
    readonly output: number
    readonly reasoning?: number
    readonly cacheRead?: number
    readonly cacheWrite?: number
  }
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

function amount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

/** Parse the fields this plugin can display from one usage object. */
export function parseGatewayTelemetryValue(value: unknown): GatewayTelemetry | undefined {
  const row = record(value)
  if (row === undefined) return undefined
  const opencode = record(row['opencode'])
  const costUsd = amount(row['cost'])
  if (opencode === undefined && costUsd === undefined) return undefined
  const listCostUsd = amount(opencode?.['list_cost'])
  const allowanceUsd = amount(opencode?.['allowance'])
  const rawSource = opencode?.['billing_source']
  const billingSource = typeof rawSource === 'string' && rawSource.length > 0 && rawSource.length <= 32
    ? rawSource : undefined
  const estimated = opencode?.['estimated'] === true ? true : undefined
  const rawTokens = record(opencode?.['tokens'])
  const token = (key: string): number | undefined => {
    const entry = rawTokens?.[key]
    return typeof entry === 'number' && Number.isFinite(entry) && entry >= 0 ? entry : undefined
  }
  const inputTokens = token('input')
  const outputTokens = token('output')
  const reasoningTokens = token('reasoning')
  const cacheReadTokens = token('cache_read')
  const cacheWrite5m = token('cache_write_5m')
  const cacheWrite1h = token('cache_write_1h')
  const cacheWriteTokens = cacheWrite5m === undefined && cacheWrite1h === undefined
    ? undefined
    : (cacheWrite5m ?? 0) + (cacheWrite1h ?? 0)
  const billedTokens = inputTokens === undefined || outputTokens === undefined
    ? undefined
    : {
        input: inputTokens,
        output: outputTokens,
        ...reasoningTokens === undefined ? {} : { reasoning: reasoningTokens },
        ...cacheReadTokens === undefined ? {} : { cacheRead: cacheReadTokens },
        ...cacheWriteTokens === undefined ? {} : { cacheWrite: cacheWriteTokens },
      }
  return {
    ...costUsd === undefined ? {} : { costUsd },
    ...estimated === undefined ? {} : { estimated },
    ...listCostUsd === undefined ? {} : { listCostUsd },
    ...allowanceUsd === undefined ? {} : { allowanceUsd },
    ...billingSource === undefined ? {} : { billingSource },
    ...billedTokens === undefined ? {} : { billedTokens },
  }
}

/**
 * Find the richest usage object in one decoded JSON event.
 *
 * Shapes differ by protocol: Chat has `usage` at the root, Anthropic also puts
 * it at the root of `message_delta`, and Responses nests it under
 * `response.usage`. Walking for every `usage` key handles all three and
 * ignores partial events that carry no OpenCode extension.
 */
export function extractGatewayTelemetry(value: unknown): GatewayTelemetry | undefined {
  let best: GatewayTelemetry | undefined
  const visit = (node: unknown, depth: number): void => {
    if (depth > 7) return
    if (Array.isArray(node)) {
      for (const child of node) visit(child, depth + 1)
      return
    }
    const row = record(node)
    if (row === undefined) return
    if (Object.hasOwn(row, 'usage')) {
      // A usage value is normally one object, but some events wrap it in a list.
      const usages = Array.isArray(row['usage']) ? row['usage'] : [row['usage']]
      for (const usage of usages) {
        const candidate = parseGatewayTelemetryValue(usage)
        if (candidate === undefined) continue
        const richness = Number(candidate.costUsd !== undefined) + Number(candidate.allowanceUsd !== undefined)
          + Number(candidate.listCostUsd !== undefined) + Number(candidate.billingSource !== undefined)
          + Number(candidate.billedTokens !== undefined) + Number(candidate.estimated !== undefined)
        const bestRichness = best === undefined ? -1 : Number(best.costUsd !== undefined)
          + Number(best.allowanceUsd !== undefined) + Number(best.listCostUsd !== undefined)
          + Number(best.billingSource !== undefined) + Number(best.billedTokens !== undefined)
          + Number(best.estimated !== undefined)
        if (richness >= bestRichness) best = candidate
      }
    }
    for (const child of Object.values(row)) {
      if (child !== row['usage']) visit(child, depth + 1)
    }
  }
  visit(value, 0)
  return best
}

/** Parse one SSE `data:` payload or a complete non-streaming JSON body. */
export function telemetryFromPayload(text: string): GatewayTelemetry | undefined {
  if (text.length === 0 || text === '[DONE]') return undefined
  try {
    return extractGatewayTelemetry(JSON.parse(text))
  } catch {
    return undefined
  }
}

/** Longest single SSE line kept; past it the line is dropped, not the stream. */
export const MAX_SSE_LINE_CHARS = 1_048_576

/** Longest joined `data:` payload of one SSE event kept. */
export const MAX_SSE_EVENT_CHARS = 1_048_576

/** Longest non-streaming body retained for one telemetry read. */
export const MAX_PLAIN_BODY_CHARS = 8 * 1_048_576

/**
 * Incremental SSE field scanner, following the event-stream grammar.
 *
 * The main stream is parsed by pi-ai; this one only feeds telemetry, but it
 * sees the same bytes, so it survives what the wire actually does: a UTF-8
 * codepoint split across chunks (TextDecoder's streaming mode), CRLF split
 * between two chunks, a leading BOM, comments, and one JSON payload spread over
 * several `data:` lines. Everything is bounded: an oversized line or event is
 * discarded instead of growing memory with the stream.
 */
class SseTelemetryScanner {
  private buffer = ''
  private data = ''
  private dataOverflow = false
  private lineOverflow = false
  private atStart = true
  private pendingCr = false
  private latest: GatewayTelemetry | undefined

  /** Feed decoded text; complete events are dispatched as they end. */
  push(text: string): void {
    if (this.atStart && text.length > 0) {
      this.atStart = false
      if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
    }
    this.buffer += text
    let start = 0
    for (let index = 0; index < this.buffer.length; index += 1) {
      const char = this.buffer[index]
      if (char !== '\r' && char !== '\n') {
        this.pendingCr = false
        continue
      }
      // CR terminates the line on its own; a following LF belongs to the same
      // terminator and is swallowed by `pendingCr` when it arrives next chunk.
      const line = this.buffer.slice(start, index)
      start = index + 1
      if (char === '\n' && this.pendingCr) {
        this.pendingCr = false
        continue
      }
      this.pendingCr = char === '\r'
      this.line(line)
    }
    this.buffer = this.buffer.slice(start)
    if (this.buffer.length > MAX_SSE_LINE_CHARS) {
      this.buffer = ''
      this.lineOverflow = true
    }
  }

  /** Flush the trailing partial line and event at end of stream. */
  finish(): GatewayTelemetry | undefined {
    if (this.buffer.length > 0) this.line(this.buffer)
    this.buffer = ''
    this.dispatch()
    return this.latest
  }

  private line(raw: string): void {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw
    if (line.length === 0) {
      this.dispatch()
      return
    }
    if (line.startsWith(':')) return
    const colon = line.indexOf(':')
    const field = colon < 0 ? line : line.slice(0, colon)
    if (field !== 'data') return
    const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '')
    if (this.dataOverflow) return
    const next = this.data.length === 0 ? value : `${this.data}\n${value}`
    if (next.length > MAX_SSE_EVENT_CHARS) {
      this.dataOverflow = true
      this.data = ''
      return
    }
    this.data = next
  }

  private dispatch(): void {
    const overflow = this.lineOverflow || this.dataOverflow
    this.lineOverflow = false
    this.dataOverflow = false
    const payload = this.data
    this.data = ''
    if (overflow) return
    const found = telemetryFromPayload(payload)
    if (found !== undefined) this.latest = found
  }
}

/**
 * Observe a response clone and return the final reported telemetry, if any.
 * Streams are scanned incrementally and never retained as a whole.
 */
export async function readGatewayTelemetry(response: Response): Promise<GatewayTelemetry | undefined> {
  if (response.body === null) return undefined
  const type = response.headers.get('content-type')?.toLowerCase() ?? ''
  // A proxy may strip or rewrite the content type, so an unlabelled body is
  // classified by its first bytes: SSE frames start with a field or a comment.
  let sse: boolean | undefined = type.includes('text/event-stream')
    ? true
    : type.includes('json') ? false : undefined
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  const scanner = new SseTelemetryScanner()
  let plain = ''
  let plainOverflow = false
  let pending = ''
  const sniff = (text: string): void => {
    pending += text
    const head = pending.replace(/^\uFEFF/, '').trimStart()
    if (head.length === 0) return
    const markers = ['data:', 'event:', ':']
    if (markers.some(marker => head.startsWith(marker))) sse = true
    // A short head may be the first half of a marker: wait for more bytes.
    else if (markers.some(marker => marker.startsWith(head))) return
    else sse = false
    const feed = pending
    pending = ''
    if (sse) scanner.push(feed)
    else plain = feed
  }
  const absorbPlain = (text: string): void => {
    if (plainOverflow) return
    const next = plain + text
    if (next.length > MAX_PLAIN_BODY_CHARS) {
      plainOverflow = true
      plain = ''
    } else {
      plain = next
    }
  }
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      const text = decoder.decode(value, { stream: true })
      if (sse === undefined) {
        sniff(text)
      } else if (sse) {
        scanner.push(text)
      } else {
        absorbPlain(text)
      }
    }
    const tail = decoder.decode()
    if (sse === undefined) {
      sniff(tail)
      // A body of nothing but whitespace names no telemetry either way.
      if (sse === undefined) return undefined
    } else if (sse) {
      scanner.push(tail)
    }
    if (sse) return scanner.finish()
    absorbPlain(tail)
    return plainOverflow ? undefined : telemetryFromPayload(plain)
  } catch {
    // Observation must never break or delay the actual response.
    return sse === true ? scanner.finish() : undefined
  } finally {
    reader.releaseLock()
  }
}

/**
 * Start passive observation of a successful response. Returns undefined for
 * failure responses and bodies that cannot be cloned.
 */
export function observeGatewayTelemetry(response: Response): Promise<GatewayTelemetry | undefined> | undefined {
  if (!response.ok) return undefined
  try {
    return readGatewayTelemetry(response.clone()).catch(() => undefined)
  } catch {
    return undefined
  }
}
