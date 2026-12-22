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
  /** USD at the model's list price, including peak/long-context pricing. */
  readonly listCostUsd?: number
  /** USD this request counted toward Go usage limits. */
  readonly allowanceUsd?: number
  /** `free`, `balance`, `go`, `go-plus`, `go-teams`, or `byok`. */
  readonly billingSource?: string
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
  return {
    ...costUsd === undefined ? {} : { costUsd },
    ...listCostUsd === undefined ? {} : { listCostUsd },
    ...allowanceUsd === undefined ? {} : { allowanceUsd },
    ...billingSource === undefined ? {} : { billingSource },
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
        const bestRichness = best === undefined ? -1 : Number(best.costUsd !== undefined)
          + Number(best.allowanceUsd !== undefined) + Number(best.listCostUsd !== undefined)
          + Number(best.billingSource !== undefined)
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

/**
 * Observe a response clone and return the final reported telemetry, if any.
 * Streams are scanned line by line and never retained as a whole.
 */
export async function readGatewayTelemetry(response: Response): Promise<GatewayTelemetry | undefined> {
  if (response.body === null) return undefined
  const type = response.headers.get('content-type')?.toLowerCase() ?? ''
  const sse = type.includes('text/event-stream')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let plain = ''
  let latest: GatewayTelemetry | undefined
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      const text = decoder.decode(value, { stream: true })
      if (!sse) {
        plain += text
        continue
      }
      buffer += text
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const trimmed = line.trimStart()
        if (!trimmed.startsWith('data:')) continue
        const found = telemetryFromPayload(trimmed.slice(5).trim())
        if (found !== undefined) latest = found
      }
    }
    if (sse) {
      buffer += decoder.decode()
      for (const line of buffer.split(/\r?\n/)) {
        const trimmed = line.trimStart()
        if (!trimmed.startsWith('data:')) continue
        const found = telemetryFromPayload(trimmed.slice(5).trim())
        if (found !== undefined) latest = found
      }
    } else {
      plain += decoder.decode()
      latest = telemetryFromPayload(plain)
    }
  } catch {
    // Observation must never break or delay the actual response.
    return latest
  } finally {
    reader.releaseLock()
  }
  return latest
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
