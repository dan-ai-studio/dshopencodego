/**
 * The OpenCode Go adapter: one route, one live catalog, one mandatory header.
 *
 * The gateway has two requirements a generic pi-ai route cannot express — a
 * model list that rotates faster than any shipped catalog, and a per
 * conversation `x-opencode-session` routing header — so this adapter owns both
 * instead of delegating them to configuration.
 *
 * Each operation reads the current configuration and resolves the catalog
 * snapshot once, before its first await, so a settings change reaches the next
 * request and never mixes two catalog generations inside one call.
 *
 * @module @dan-ai-studio/dshopencodego/adapter
 */

import type { Api, AssistantMessageEvent, Model, ModelThinkingLevel, Usage as PiUsage } from '@earendil-works/pi-ai'
// Subpath imports: the package root also re-exports every provider's wire
// implementation, which this plugin does not mount. See catalog/index.ts.
import { getSupportedThinkingLevels } from '@earendil-works/pi-ai/models'
import { normalizeContext } from '@earendil-works/pi-ai/utils/transcript'
import {
  attributionHeaders,
  contentHasImage,
  isTokenDelta,
  LlmAdapter,
  LlmError,
  ReasoningEffortId,
  resolveRetryPolicy,
} from '@deepseek-ai/dsh-llm'
import type {
  GenerateOptions,
  ImageAttachmentAccess,
  LlmImageRequestPricing,
  LlmModelInfo,
  LlmResolvedModelInfo,
  PreparedAdapterCall,
  ResolvedRetryPolicy,
  StreamChunk,
  TokenUsage,
} from '@deepseek-ai/dsh-llm'
import type { AttachmentStore, ImageAttachmentRef } from '@deepseek-ai/dsh-attachment'
import { idleWatchdog, timeoutOf } from '@deepseek-ai/dsh-timeout'
import { DISPLAY_NAME, PROVIDER_ID, OpencodeGoCatalog } from './catalog/index.ts'
import type { CatalogSnapshot } from './catalog/index.ts'
import type { GoDoc } from './catalog/go-doc.ts'
import { toPiModel } from './catalog/metadata.ts'
import type { WireProtocol } from './catalog/protocol.ts'
// Baked-in fallback for a cold start: validated and endpoint-checked by the
// catalog itself, so a stale or foreign seed reads as absent.
import seedSnapshot from './catalog/seed.snapshot.json' with { type: 'json' }
import { assertBaseURL, assertStreamIdleTimeoutMs } from './config.ts'
import type { OpencodeGoConfig, OpencodeGoModelLimits } from './config.ts'
import { toPiContext, toStreamChunks } from './conversion/index.ts'
import type { PiImageRequestContext } from './conversion/index.ts'
import { isModelEnabled, recommendedIds } from './models.ts'
import { goQuotaFor } from './go-limits.ts'
import { estimateInputTokens, resolveFittedMaxTokens } from './context-fit.ts'
import { providerHeaders } from './session-header.ts'
import type { SessionLineage } from './session-header.ts'
import { gzipRequestInit, isOfficialOpenCodeHost } from './request-encoding.ts'
import { observeGatewayTelemetry } from './gateway-usage.ts'
import type { GatewayTelemetry } from './gateway-usage.ts'
import { IMAGE_BUDGET } from './image-budget.ts'
import type { RequestRecorder, RequestSpan } from './request-log/store.ts'

/**
 * pi-ai thinking formats that answer an unset effort with an explicit disable.
 * Every other format omits the parameter and lets the provider decide, so only
 * these need a default effort to avoid silently turning thinking off.
 */
const DISABLES_THINKING_WHEN_UNSET: ReadonlySet<string> = new Set(['deepseek', 'zai', 'qwen', 'qwen-chat-template'])

/** Apply one request's configured capacities without touching the catalog. */
function withModelLimit(model: Model<Api>, limits: OpencodeGoModelLimits): Model<Api> {
  const limit = limits[model.id]
  if (limit === null || limit === undefined) return model
  return {
    ...model,
    contextWindow: limit.contextWindow ?? model.contextWindow,
    maxTokens: limit.maxTokens ?? model.maxTokens,
  }
}

/**
 * Resolve one request's stop sequences against the model's protocol.
 *
 * The seam's stop control reaches a route only through the provider's own
 * field, and pi-ai models none: its Anthropic options carry no stop sequences
 * and that adapter ignores `samplingParams`, and its Responses options define
 * no stop-sequence parameter at all. Only the OpenAI-compatible adapters merge
 * arbitrary body fields, and `stop` is exactly the field Chat Completions
 * defines, so a completions model can honor it. Every other protocol refuses:
 * silently dropping the sequences would let a caller believe generation halts
 * at a string the model never sees.
 * @param model - the exact model this request will use.
 * @param stop - the caller's stop sequences, when it named any.
 * @returns the sequences to send, or undefined when the caller named none.
 * @throws {LlmError} `UNSUPPORTED_OPTION` for a protocol with no reachable
 *   stop-sequence parameter.
 */
function stopSequencesFor(model: Model<Api>, stop: readonly string[] | undefined): readonly string[] | undefined {
  if (stop === undefined) return undefined
  if (model.api === 'openai-completions') return stop
  throw new LlmError(
    `opencode-go model "${model.id}" speaks ${model.api}, which has no stop-sequence parameter this adapter can reach;`
    + ' drop GenerateOptions.stop for this model',
    'UNSUPPORTED_OPTION',
  )
}

/**
 * Read a fetch input's URL without touching its body.
 */
function requestUrl(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.toString()
  return input.url
}

/**
 * Measure a fetch body without reading it.
 *
 * Only in-memory bodies have a knowable size: strings, byte arrays, and
 * views over them. Anything else (streams, form data, blobs) travels without
 * being measured — the record omits the size rather than consuming the body
 * to learn it.
 */
function bodyBytes(body: unknown): number | undefined {
  if (typeof body === 'string') return Buffer.byteLength(body)
  if (body instanceof ArrayBuffer) return body.byteLength
  if (ArrayBuffer.isView(body)) return body.byteLength
  return undefined
}

/**
 * Estimate the image share of one request's wire bytes, from the messages
 * before conversion.
 *
 * Every attached image travels as base64 (or raw bytes on the one protocol
 * that sends them so), so the estimate uses the base64 size — the larger
 * of the two — and can only understate the text residual, never inflate
 * the parts past the whole. Repeated occurrences of one attachment travel
 * once: the conversion dedupes by attachment id, and so does this walk.
 * An offloaded placeholder travels as text, not bytes, and is skipped the
 * same way. Each image is capped at the route's encoded-byte target,
 * mirroring the preparation the conversion applies. Absent when the
 * request carries no image bytes at all, so the common text-only request
 * records nothing extra.
 * @param messages - the request's messages, exactly as the caller passed them.
 * @param capBytes - per-image encoded-byte target, before base64 expansion.
 * @returns estimated image wire bytes, or undefined when there are none.
 */
export function estimateImageWireBytes(
  messages: GenerateOptions['messages'],
  capBytes: number,
): number | undefined {
  const seen = new Set<string>()
  let total = 0
  const cap = Math.max(0, capBytes)
  for (const message of messages) {
    for (const block of message.content) {
      if (block.type !== 'image' || block.offloaded === true) continue
      const id: string = block.attachment.attachmentId
      if (seen.has(id)) continue
      seen.add(id)
      total += Math.ceil(Math.min(block.attachment.bytes, cap) / 3) * 4
    }
  }
  return seen.size === 0 ? undefined : total
}

/** Image machinery the adapter reads once per request. */
export interface OpencodeGoImageAccess {
  /** Resolve the durable attachment service at request time. */
  readonly resolveAttachments: () => AttachmentStore | undefined
  /** Bridge one attachment reference into the current tool execution world. */
  readonly resolveImageAccess: (attachments: AttachmentStore, ref: ImageAttachmentRef) => ImageAttachmentAccess | undefined
}

/**
 * Read the reasoning breakdown off the raw pi-ai stream.
 *
 * `toStreamChunks` projects pi-ai usage onto the Harness counts and drops the
 * reasoning breakdown with it (`conversion/stream.ts`, `mapUsage`), and this
 * adapter converts nothing itself — so the count is taken here, where it is
 * still attached to the same terminal event the usage chunk is derived from,
 * and handed to the meter with that chunk. pi-ai reports it as a subset of
 * `output`, which is why the meter counts it without adding it to a total.
 * @param events - the pi-ai event stream for one call.
 * @param observe - receives each terminal event's usage before conversion.
 * @returns the same events, unchanged and in order.
 */
async function* observingTerminalUsage(
  events: AsyncIterable<AssistantMessageEvent>,
  observe: (usage: PiUsage) => void,
): AsyncIterable<AssistantMessageEvent> {
  for await (const event of events) {
    if (event.type === 'done') observe(event.message.usage)
    else if (event.type === 'error') observe(event.error.usage)
    yield event
  }
}

/** Constructor inputs for {@link OpencodeGoAdapter}. */
export interface OpencodeGoAdapterOptions {
  /** Current configuration, re-read at every operation. */
  readonly config: () => OpencodeGoConfig
  /** Resolve the route credential; a miss must fail loud, never fall back. */
  readonly resolveApiKey: () => Promise<string | undefined>
  /** Image input machinery; absent refuses image content. */
  readonly imageAccess?: OpencodeGoImageAccess
  /** Observe a catalog source falling back to retained data. */
  readonly onFallback?: (detail: { url: string; error: unknown; kept: number }) => void
  /** Observe gateway models this build cannot configure. */
  readonly onUnconfigured?: (detail: { id: string; reason: string }[]) => void
  /** Observe assistant history degrading to provider-neutral conversion. */
  readonly onReplayDegrade?: (reason: string) => void
  /**
   * Read the provider documentation. Defaults to the real fetch; tests inject
   * a fixed document so the suite stays offline. Production omits this.
   */
  readonly readDocument?: () => Promise<GoDoc>
  /**
   * Where the discovered provider-document paths are remembered.
   *
   * Absent means the plugin keeps them in memory only, which costs one
   * discovery per start and nothing else.
   */
  readonly cacheDir?: string
  /**
   * The fetch every gateway request is made through.
   *
   * A factory rather than a function: the pin follows the configuration, and
   * the configuration is live. A request made after a pin was set goes to
   * the pinned address without the adapter being rebuilt.
   */
  readonly fetch?: () => typeof fetch
  /**
   * Observe the provider's own usage for one completed call. This is the only
   * honest source of token counts: the gateway's `/usage` endpoint reports
   * account percentages, not tokens.
   */
  readonly onUsage?: (detail: { model: string; usage: TokenUsage; telemetry?: GatewayTelemetry }) => void
  /**
   * Record one request's span. The recorder returns undefined unless the
   * profile enabled the log, so a disabled log costs one call and one
   * boolean read per request and constructs nothing.
   */
  readonly requestLog?: RequestRecorder
  /**
   * Resolve a session's lineage from the Host registry, when available.
   * Root sessions return undefined (affinity is the session id itself).
   */
  readonly sessionLineage?: (sessionId: string) => SessionLineage | undefined
}

/** The catalog and the configuration facts it was built from. */
interface CatalogCache {
  readonly key: string
  readonly catalog: OpencodeGoCatalog
}

/**
 * The single `opencode-go` route's adapter.
 *
 * The catalog is cached per endpoint, refresh interval, and protocol-override
 * set: changing any of those builds a new one, while a settings change that
 * touches none of them keeps the cached snapshot for its full TTL.
 */
export class OpencodeGoAdapter extends LlmAdapter {
  private cache: CatalogCache | undefined

  private readonly options: OpencodeGoAdapterOptions

  constructor(options: OpencodeGoAdapterOptions) {
    super()
    this.options = options
  }

  /** The catalog for one configuration, rebuilt when its owned facts change. */
  catalogOf(config: OpencodeGoConfig): OpencodeGoCatalog {
    const key = `${config.baseURL}|${String(config.refreshMinutes)}|${JSON.stringify(config.modelProtocols)}`
    if (this.cache?.key !== key) {
      this.cache = {
        key,
        catalog: new OpencodeGoCatalog({
          baseURL: assertBaseURL(config.baseURL),
          refreshMs: config.refreshMinutes * 60_000,
          defaults: {
            // A guess for a model no source sizes, kept in step with the
            // llm-pi-ai route defaults: modern models are roomier than the
            // 2026-era numbers these replace, and undersizing one fails a
            // request the gateway would have served.
            contextWindow: 1_000_000,
            maxTokens: 128_000,
            input: ['text'],
          },
          overrides: config.modelProtocols,
          // The bundled seed is validated (and endpoint-checked) by the
          // catalog; an out-of-date or foreign seed reads as absent.
          seed: seedSnapshot,
          ...this.options.readDocument === undefined ? {} : { readDocument: this.options.readDocument },
          ...this.options.cacheDir === undefined ? {} : { cacheDir: this.options.cacheDir },
          ...this.options.fetch === undefined ? {} : { fetch: this.options.fetch },
          observers: {
            ...this.options.onFallback === undefined ? {} : { onFallback: this.options.onFallback },
            ...this.options.onUnconfigured === undefined ? {} : { onUnconfigured: this.options.onUnconfigured },
          },
        }),
      }
    }
    return this.cache.catalog
  }

  override providerInfo(provider: string): { id: string; name: string } {
    return { id: provider, name: DISPLAY_NAME }
  }

  /**
   * This route declares no request-image pricing, and that is a decision
   * rather than an omission.
   *
   * `priceImages` must answer with the visual tokens the wire actually carries
   * for every image occurrence, and nothing available to this plugin can
   * answer that. The route fronts several model families behind three
   * protocols whose vision accounting differs and is not published by the
   * gateway; the catalog carries text rates only (`ModelCost` is input,
   * output, cache read and cache write) and states no vision rule; and the one
   * implementation shipped upstream anchors on a single provider's own
   * published accounting (`dsh-llm-deepseek`). An invented number would not
   * fail loudly: the token meter sums these values into its surface estimate
   * and the retention policy spends real budget against them, so a wrong
   * answer is worse than the contract's own default — declaring none, which
   * leaves every consumer on its neutral estimate. Revisit this once the
   * gateway's per-family visual accounting is known and checked against the
   * usage it reports.
   */
  override imageRequestPricing(_provider: string, _model: string): LlmImageRequestPricing | undefined {
    return undefined
  }

  override async listModels(_provider: string): Promise<readonly LlmModelInfo[]> {
    const config = this.options.config()
    const snapshot = await this.catalogOf(config).snapshot()
    // DSH resolves every listed model before showing the provider, so an
    // unconfigurable id belongs in the settings diagnostics, not this list.
    const facts = [...snapshot.facts.values()]
    // The same default the settings page marks: without explicit switches the
    // top few by published monthly estimate stay enabled.
    const plan = config.goPlan ?? 'go'
    const rows = facts.map((fact) => {
      const quota = snapshot.gatewayQuotas?.get(fact.id) ?? snapshot.documentQuotas?.get(fact.id) ?? goQuotaFor(fact.id)
      return { ...fact, ...quota === undefined ? {} : { goQuota: quota } }
    })
    const recommended = recommendedIds(rows, plan)
    return rows
      .map(fact => ({ ...fact, recommended: recommended.has(fact.id) }))
      .filter(fact => isModelEnabled(fact, config.modelVisibility))
      .map(fact => ({
        provider: PROVIDER_ID,
        id: fact.id,
        name: fact.name,
        inputModalities: [...fact.input],
      }))
  }

  override async resolveModel(_provider: string, model: string, _signal?: AbortSignal): Promise<LlmResolvedModelInfo> {
    const config = this.options.config()
    const snapshot = await this.catalogOf(config).forModel(model)
    const facts = snapshot.facts.get(model)
    if (facts === undefined) throw new LlmError(`opencode-go has no model "${model}"`, 'UNKNOWN_MODEL')
    // Only a cap the deployment explicitly configured is a request default.
    // Catalog output capacity sizes the model but must not be reserved against
    // the same context window by compaction.
    const configured = config.modelLimits[model]?.maxTokens
    return this.modelInfo(
      withModelLimit(toPiModel(facts, config.baseURL), config.modelLimits),
      configured === null || configured === undefined ? null : configured,
    )
  }

  /** Describe one model: capacities plus the reasoning levels it really offers. */
  private modelInfo(model: Model<Api>, defaultMaxTokens: number | null = model.maxTokens): LlmResolvedModelInfo {
    const reasoning: Pick<LlmResolvedModelInfo, 'reasoning'> = {}
    const levels = model.reasoning ? getSupportedThinkingLevels(model) : []
    if (levels.length > 0) {
      // A format that disables thinking when no effort is named would silently
      // strip reasoning from a model that offers levels, so it gets a default.
      const format = (model.compat as { thinkingFormat?: string } | undefined)?.thinkingFormat
      const fallback = format !== undefined && DISABLES_THINKING_WHEN_UNSET.has(format)
        ? levels.includes('high') ? 'high' : levels.findLast(level => level !== 'off')
        : undefined
      reasoning.reasoning = {
        efforts: levels.map(level => ({
          id: ReasoningEffortId(level),
          name: `${level.charAt(0).toUpperCase()}${level.slice(1)}`,
        })),
        ...fallback === undefined ? {} : { defaultEffort: ReasoningEffortId(fallback) },
      }
    }
    return {
      provider: PROVIDER_ID,
      id: model.id,
      name: model.name,
      inputModalities: [...model.input],
      context: { contextWindow: model.contextWindow },
      // The route's own output ceiling, so the host materializes it when a
      // caller names none and a caller that does name one still wins.
      ...defaultMaxTokens === null ? {} : { defaultMaxTokens },
      ...reasoning,
    }
  }

  /**
   * This route's retry policy, resolved from configuration on every read so a
   * profile edit reaches the next failed step. Absent configuration leaves the
   * host's own default in force.
   * @param _provider - unused; the mount owns exactly one route.
   * @returns the resolved policy, or undefined when none is configured.
   */
  override providerRetryPolicy(_provider: string): ResolvedRetryPolicy | undefined {
    const configured = this.options.config().retryPolicy
    return configured === undefined
      ? undefined
      : resolveRetryPolicy(configured, 'dshopencodego: retryPolicy')
  }

  /** Validate an explicit effort against the model's own levels, without clamping. */
  private resolveReasoningLevel(model: Model<Api>, effort: GenerateOptions['reasoningEffort']): ModelThinkingLevel | undefined {
    // "off" is not a level to validate: it is the absence of a request, exactly
    // like an unset effort, and the caller drops both before the wire.
    if (effort === undefined || effort === 'off') return undefined
    const supported = getSupportedThinkingLevels(model)
    if (supported.some(level => level === effort)) return effort as ModelThinkingLevel
    throw new LlmError(
      `opencode-go model "${model.id}" does not support reasoning effort "${effort}"`,
      'UNSUPPORTED_REASONING_EFFORT',
    )
  }

  /**
   * Open the request's log row.
   *
   * Called before any wait the request may hit — the catalog included — so
   * a cold catalog reads as preparation instead of invisible time, and a
   * failure before the first byte still leaves a row behind. Everything
   * here is already known or pure: the protocol arrives later, through
   * `identify`, once the catalog has answered.
   */
  private startSpan(options: GenerateOptions, config: OpencodeGoConfig, protocol?: WireProtocol): RequestSpan | undefined {
    const containsImage = options.messages.some(message => contentHasImage(message.content))
    // `headers` is computed once here and reused below, so the allowlisted
    // values the recorder takes are the exact ones sent on the wire.
    const sessionId = options.sessionId === undefined ? undefined : String(options.sessionId)
    const headers = providerHeaders(sessionId, sessionId === undefined ? undefined : this.options.sessionLineage?.(sessionId))
    // The image share is estimated before conversion, from the same blocks
    // the conversion will send: sizes here are the attachment service's
    // stored bytes, capped the way preparation caps them.
    const imageBytes = containsImage
      ? estimateImageWireBytes(options.messages, IMAGE_BUDGET.maxImageBytes)
      : undefined
    return this.options.requestLog?.start({
      model: options.model,
      sessionId: options.sessionId === undefined ? undefined : String(options.sessionId),
      ...protocol === undefined ? {} : { protocol },
      method: 'POST',
      url: config.baseURL,
      messageCount: options.messages.length,
      hasImage: containsImage,
      toolCount: options.tools?.length ?? 0,
      ...imageBytes === undefined ? {} : { imageBytes },
      headers: {
        ...options.sessionId === undefined ? {} : { session: String(options.sessionId) },
        ...typeof headers['user-agent'] === 'string' ? { userAgent: headers['user-agent'] } : {},
      },
    })
  }

  /**
   * Record a failure that happened before any request was built.
   *
   * Preparation (unlike dispatch) knows no session and no messages, so the
   * row reads as unbuilt rather than empty — but it still names the model
   * and the code, instead of leaving the caller with an error the log never
   * heard of.
   */
  private logUnstartedFailure(config: OpencodeGoConfig, model: string, error: unknown): void {
    this.options.requestLog?.start({
      model,
      sessionId: undefined,
      method: 'POST',
      url: config.baseURL,
      messageCount: 0,
      hasImage: false,
      toolCount: 0,
      headers: {},
    })?.finish(false, error instanceof LlmError ? error.code : undefined)
  }

  override async prepareCall(_provider: string, model: string, _signal?: AbortSignal): Promise<PreparedAdapterCall> {
    // Freeze one generation: the config, catalog snapshot, and model facts are
    // captured before the first await, so a settings change between preparation
    // and dispatch cannot combine one generation's capabilities with another's
    // endpoint. Mirrors llm-pi-ai's snapshot discipline.
    const config = this.options.config()
    // Fail a misconfigured timeout before any catalog wait or credential read.
    assertStreamIdleTimeoutMs(config.streamIdleTimeoutMs)
    let snapshot: CatalogSnapshot
    try {
      snapshot = await this.catalogOf(config).forModel(model)
    } catch (error: unknown) {
      this.logUnstartedFailure(config, model, error)
      throw error
    }
    const facts = snapshot.facts.get(model)
    if (facts === undefined) {
      const error = new LlmError(`opencode-go has no model "${model}"`, 'UNKNOWN_MODEL')
      this.logUnstartedFailure(config, model, error)
      throw error
    }
    // The same rule as `resolveModel`: only a cap the deployment configured is a
    // request default. The catalog's output figure describes the model, not how
    // much completion budget this deployment reserves, so a model whose output
    // equals its context window must not reserve the whole window.
    const configured = config.modelLimits[model]?.maxTokens
    const prepared = this.modelInfo(
      withModelLimit(toPiModel(facts, config.baseURL), config.modelLimits),
      configured === null || configured === undefined ? null : configured,
    )
    return {
      model: prepared,
      stream: options => {
        const span = this.startSpan(options, config, facts.api)
        return this.streamWithSnapshot(options, config, snapshot, span)
      },
    }
  }

  override async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    const config = this.options.config()
    // Same fail-fast as prepareCall: a bad timeout never reaches the watchdog.
    assertStreamIdleTimeoutMs(config.streamIdleTimeoutMs)
    // The row opens before the catalog wait, for the same reason as above:
    // a cold catalog must read as preparation, and its failure must leave
    // a row behind. The protocol follows once the catalog has answered.
    const span = this.startSpan(options, config)
    let snapshot: CatalogSnapshot
    try {
      snapshot = await this.catalogOf(config).forModel(options.model)
    } catch (error: unknown) {
      span?.finish(false, error instanceof LlmError ? error.code : undefined)
      throw error
    }
    yield* this.streamWithSnapshot(options, config, snapshot, span)
  }

  private async *streamWithSnapshot(
    options: GenerateOptions,
    config: OpencodeGoConfig,
    snapshot: CatalogSnapshot,
    outerSpan?: RequestSpan,
  ): AsyncIterable<StreamChunk> {
    // The row opens first — before the catalog is even looked at — so the
    // catalog wait itself reads as preparation and every failure below
    // closes the same row. A disabled log costs one call and one boolean.
    const span = outerSpan ?? this.startSpan(options, config)
    // Throws below the `try` further down never reach its `catch`, so they
    // close the row through this instead of leaving it running.
    const failSpan = (error: unknown): never => {
      span?.finish(false, error instanceof LlmError ? error.code : undefined)
      throw error
    }
    // Guard the direct path too: the prepared-call closure dispatches here,
    // and a timeout edited between preparation and dispatch must still fail
    // cleanly instead of tripping the watchdog's own assertion mid-request.
    try {
      assertStreamIdleTimeoutMs(config.streamIdleTimeoutMs)
    } catch (error: unknown) {
      failSpan(error)
    }
    const facts = snapshot.facts.get(options.model)
    if (facts === undefined) {
      // Explicit throw (not `failSpan`): like the credential check below,
      // the compiler must see the throw to narrow `facts` afterwards.
      const error = new LlmError(`opencode-go has no model "${options.model}"`, 'UNKNOWN_MODEL')
      span?.finish(false, error.code)
      throw error
    }
    const model = withModelLimit(toPiModel(facts, config.baseURL), config.modelLimits)
    // Resolved before the first await so an unsupported protocol fails the
    // request before any credential is read or any byte is sent.
    const stop = stopSequencesFor(model, options.stop)
    // `defaultMaxTokens` already carries the route's ceiling for a caller that
    // names none, so only a caller's own cap travels, clamped by a configured
    // per-model ceiling when one exists.
    const ceiling = config.modelLimits[model.id]?.maxTokens
    const requested = options.maxTokens === undefined || ceiling === null || ceiling === undefined
      ? options.maxTokens
      : Math.min(options.maxTokens, ceiling)
    // Fit the output inside the remaining window before any byte is sent:
    // an input that already fills the window fails here with
    // CONTEXT_WINDOW_EXCEEDED (so the host compresses instead of taking a
    // gateway 400), and an input-plus-output overflow shrinks this call's
    // maxTokens. History is never truncated here.
    let maxTokens: number | undefined
    const estimatedInputTokens = estimateInputTokens(options)
    try {
      maxTokens = resolveFittedMaxTokens({
        modelId: model.id,
        contextWindow: model.contextWindow,
        // The catalog output figure is a capability, not a reservation: only a
        // configured cap may become this request's output ceiling. An
        // unconfigured route leaves the field to the upstream default.
        routeMaxTokens: ceiling ?? undefined,
        requestedMaxTokens: requested,
        estimatedInputTokens,
      })
    } catch (error: unknown) {
      failSpan(error)
    }
    // Record what the wire was fitted to: the estimate travels even when
    // the cap needed no shrinking, so the row explains both quiet turns
    // and ones that went out smaller than asked.
    span?.fit(
      estimatedInputTokens,
      maxTokens,
      requested !== undefined && maxTokens !== undefined && maxTokens < requested,
    )
    const apiKey = await this.options.resolveApiKey()
    if (apiKey === undefined || apiKey.length === 0) {
      // Explicit throw (not `failSpan`): the compiler must see the throw to
      // narrow `apiKey` to a string for the SDK call below.
      const error = new LlmError('dshopencodego: no credential resolved for the opencode-go route', 'MISSING_CREDENTIAL')
      span?.finish(false, error.code)
      throw error
    }
    let reasoning: ModelThinkingLevel | undefined
    try {
      reasoning = this.resolveReasoningLevel(model, options.reasoningEffort)
    } catch (error: unknown) {
      failSpan(error)
    }

    const consumer = new AbortController()
    const upstream = options.signal === undefined ? consumer.signal : AbortSignal.any([options.signal, consumer.signal])
    using watchdog = idleWatchdog(upstream, config.streamIdleTimeoutMs, 'LLM_STREAM_IDLE_TIMEOUT')
    // This call's own deadline is a fact to capture before `consumer.abort`
    // below: `AbortSignal.any` reports the reason of the last source that
    // aborted, so our own abort would overwrite the watchdog's TimeoutReason
    // and the catch would read a plain cancellation instead of the timeout.
    let timedOut = false

    // The protocol arrives with the facts; a row the caller opened gets it
    // filled in now (a second call is a no-op by construction).
    span?.identify(facts.api)
    const containsImage = options.messages.some(message => contentHasImage(message.content))
    // The wire headers for this request. The span took its allowlisted copy
    // at open time; this is the object actually sent.
    const headers = providerHeaders(options.sessionId === undefined ? undefined : String(options.sessionId))
    // The fetch one request goes through. The wrapper adds optional gzip,
    // records the wire facts when a span exists, and passively clones a
    // successful response so gateway-reported cost/allowance fields can be
    // read without changing the stream pi-ai consumes.
    const fetchFactory = this.options.fetch
    const gzip = config.requestGzip !== false && isOfficialOpenCodeHost(config.baseURL)
    let telemetryPromise: Promise<GatewayTelemetry | undefined> | undefined
    const requestFetch = (): typeof fetch => {
      const base = fetchFactory === undefined ? globalThis.fetch : fetchFactory()
      return (async (input: Parameters<typeof fetch>[0], init?: RequestInit): Promise<Response> => {
        // Record the uncompressed body size. The logged image estimate is in
        // uncompressed base64 bytes too; measuring after gzip made
        // `requestBytes - imageBytes` read as zero or negative text bytes.
        const rawBytes = bodyBytes(init?.body)
        const wire = gzip ? await gzipRequestInit(init) : init
        const response = await base(input, wire)
        span?.request(
          typeof wire?.method === 'string' ? wire.method : 'POST',
          requestUrl(input),
          rawBytes ?? bodyBytes(wire?.body),
        )
        span?.status(response.status)
        if (response.ok) telemetryPromise = observeGatewayTelemetry(response)
        return response
      }) as typeof fetch
    }

    // Set once the span's terminal outcome is written. The stream loop's own
    // finally cannot tell a thrown timeout/stream error from a caller that
    // stopped consuming, so only the outer catch and the finish chunk record
    // the outcome; the outer finally marks a genuinely abandoned stream.
    let spanOutcomeRecorded = false
    try {
      if (containsImage && !model.input.includes('image')) {
        throw new LlmError(`opencode-go model "${model.id}" does not support image input`, 'UNSUPPORTED_CONTENT')
      }
      let imageRequest: PiImageRequestContext | undefined
      if (containsImage) {
        const access = this.options.imageAccess
        const store = access?.resolveAttachments()
        if (access === undefined || store === undefined) {
          throw new LlmError('dshopencodego image input requires the durable attachment service', 'UNSUPPORTED_CONTENT')
        }
        imageRequest = {
          attachments: store,
          resolveImageAccess: ref => access.resolveImageAccess(store, ref),
          // DSH's own route budgets, stated on every request: the attachment
          // store takes a target rather than reading a default, so the numbers
          // have to be named here.
          maxRequestImageBytes: IMAGE_BUDGET.maxRequestBytes,
          requestImagePolicy: {
            maxPixels: IMAGE_BUDGET.maxPixels,
            maxImageBytes: IMAGE_BUDGET.maxImageBytes,
          },
        }
      }
      const context = imageRequest === undefined
        ? await toPiContext(options, undefined, this.options.onReplayDegrade)
        : await toPiContext({ ...options, signal: watchdog.signal }, imageRequest, this.options.onReplayDegrade)
      // The terminal event's reasoning count, read before the conversion drops
      // it; only the event carrying it is observed, so a turn that reports none
      // leaves this undefined rather than zero.
      let reportedReasoning: number | undefined
      // The terminal usage the span closes with; set by the usage chunk,
      // read by the finish chunk that always follows it.
      let pendingUsage: TokenUsage | undefined
      const events = observingTerminalUsage(snapshot.provider.streamSimple(model, normalizeContext(context), {
        apiKey,
        ...reasoning === undefined || reasoning === 'off' ? {} : { reasoning },
        ...options.temperature === undefined ? {} : { temperature: options.temperature },
        ...maxTokens === undefined ? {} : { maxTokens },
        // `samplingParams` is merged into the request body as-is by the
        // OpenAI-compatible adapters, and `stop` is Chat Completions' own
        // stop-sequence field — the one place this control reaches the wire.
        ...stop === undefined ? {} : { samplingParams: { stop: [...stop] } },
        ...options.sessionId === undefined ? {} : { sessionId: String(options.sessionId) },
        signal: watchdog.signal,
        // The gateway refuses a request without `x-opencode-session`; the
        // attribution user-agent rides along on the same object. Computed
        // once above so the request log can reuse the allowlisted values.
        headers,
        // The request goes to the gateway, so it goes through the fetch that
        // honours the gateway's pin — and through the system's own resolution
        // when the pinned address turns out to be gone. Invoked once per
        // request, exactly as the factory was before.
        fetch: requestFetch(),
        // The agent recovery layer owns visible attempts; one adapter call is
        // one SDK attempt.
        maxRetries: 0,
      }), usage => { reportedReasoning = usage.reasoning })
      const iterator = toStreamChunks(events, model.contextWindow, options.signal, model.id)[Symbol.asyncIterator]()
      let exhausted = false
      try {
        while (true) {
          const result = await watchdog.next(iterator)
          if (timeoutOf(watchdog.signal, 'LLM_STREAM_IDLE_TIMEOUT') !== undefined) {
            throw new LlmError('opencode-go stream idle timeout', 'TIMEOUT')
          }
          if (result.done) {
            exhausted = true
            return
          }
          // The span is undefined unless the profile enabled the log, so the
          // check short-circuits before the chunk is even classified.
          if (span !== undefined && isTokenDelta(result.value)) span.token()
          // One completed tool call: the row names what ran, like the
          // Harness's own per-turn execution summary.
          if (span !== undefined && result.value.type === 'block-end' && result.value.block.type === 'tool-call') {
            span.toolCall(result.value.block.name)
          }
          if (result.value.type === 'usage') {
            pendingUsage = result.value.usage
            const telemetry = telemetryPromise === undefined ? undefined : await telemetryPromise
            this.options.onUsage?.({
              model: options.model,
              usage: {
                ...result.value.usage,
                // pi-ai reports this as part of `output`, and `mapUsage` drops
                // it; the meter records it without adding it to a total.
                ...reportedReasoning === undefined || reportedReasoning <= 0
                  ? {}
                  : { reasoningTokens: reportedReasoning },
              },
              ...telemetry === undefined ? {} : { telemetry },
            })
          } else if (result.value.type === 'finish') {
            // The usage chunk always precedes the finish chunk, so the span
            // closes here with the terminal counts in hand.
            const reason = result.value.reason
            const ok = reason.kind === 'stop' || reason.kind === 'tool-calls' || reason.kind === 'max-tokens'
            const usage = pendingUsage === undefined ? undefined : {
              inputTokens: pendingUsage.inputTokens,
              outputTokens: pendingUsage.outputTokens,
              ...pendingUsage.cacheReadTokens === undefined
                ? {}
                : { cacheReadTokens: pendingUsage.cacheReadTokens },
              ...pendingUsage.cacheWriteTokens === undefined
                ? {}
                : { cacheWriteTokens: pendingUsage.cacheWriteTokens },
              ...reportedReasoning === undefined || reportedReasoning <= 0
                ? {}
                : { reasoningTokens: reportedReasoning },
            }
            span?.finish(
              ok,
              ok ? undefined : (reason as { failure?: { code?: string } }).failure?.code,
              usage,
            )
            spanOutcomeRecorded = true
          }
          yield result.value
        }
      } finally {
        if (!exhausted) {
          timedOut = timeoutOf(watchdog.signal, 'LLM_STREAM_IDLE_TIMEOUT') !== undefined
          consumer.abort('opencode-go stream consumer stopped')
          try {
            // The deadline owns a demand the iterator may never settle, and an
            // async generator queues its own return behind that demand, so
            // awaiting this release would park the failure — including the
            // TIMEOUT error below — behind work that never finishes. The abort
            // above owns SDK termination; this call only hands the iterator
            // back, and a rejection while unwinding the abandoned stream is
            // already covered by that signal.
            void Promise.resolve(iterator.return(undefined)).catch(() => {})
          } catch (_abortedSdkTeardown) {
            // The stable signal already owns SDK termination.
          }
        }
      }
    } catch (error: unknown) {
      if (timedOut || timeoutOf(watchdog.signal, 'LLM_STREAM_IDLE_TIMEOUT') !== undefined) {
        spanOutcomeRecorded = true
        span?.finish(false, 'TIMEOUT')
        throw new LlmError('opencode-go stream idle timeout', 'TIMEOUT', { cause: error })
      }
      if (options.signal?.aborted) {
        spanOutcomeRecorded = true
        span?.finish(false, 'ABORTED')
        throw new LlmError('opencode-go request aborted by caller', 'ABORTED', { cause: error })
      }
      spanOutcomeRecorded = true
      span?.finish(false, error instanceof LlmError ? error.code : undefined)
      throw error
    } finally {
      consumer.abort('opencode-go stream consumer stopped')
      // Reached without an error or a terminal finish chunk: the caller
      // stopped consuming before the stream ended.
      if (!spanOutcomeRecorded) span?.finish(false, 'ABORTED')
    }
  }
}

/** Re-exported so a composition can assert the attribution contract in one place. */
export { attributionHeaders }
