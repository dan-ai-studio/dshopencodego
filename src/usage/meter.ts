/**
 * The since-boot usage meter.
 *
 * The gateway's `/usage` endpoint reports account percentages, not tokens, so
 * the only honest source of per-model token counts is the usage the provider
 * itself returns on each completed call. This meter accumulates exactly that,
 * per model and in total, for the lifetime of the process — and says so: the
 * number is labelled "since this Harness started", never "today".
 *
 * A conversation's own totals are durable and are folded from the session log
 * by the client, which is why nothing here persists.
 *
 * @module @dan-ai-studio/dshopencodego/usage/meter
 */

import type { TokenUsage } from '@deepseek-ai/dsh-llm'
import type { GatewayTelemetry } from '../gateway-usage.ts'

/** Gateway-billed token counts accumulated across calls. */
export interface BilledTokenTotals {
  readonly input: number
  readonly output: number
  readonly reasoning?: number
  readonly cacheRead?: number
  readonly cacheWrite?: number
}

/** Token counts and call count for one model, or for every model. */
export interface MeterTotals {
  readonly calls: number
  readonly inputTokens: number
  readonly outputTokens: number
  readonly cacheReadTokens: number
  readonly cacheWriteTokens: number
  /** Sum of the four token fields, which is what a provider bills. */
  readonly totalTokens: number
  /**
   * Reasoning/thinking tokens the provider reported. This is a *subset* of
   * `outputTokens` — pi-ai documents `Usage.reasoning` as included in
   * `output`, and both of its wire parsers fold it in (OpenAI's
   * `completion_tokens` and Anthropic's `output_tokens` already contain it) —
   * so it is counted here and deliberately kept out of `totalTokens`, which
   * would otherwise bill the same tokens twice. Absent until a call reports a
   * positive count; providers that publish no breakdown leave it out.
   */
  readonly reasoningTokens?: number
  /** Calls whose final gateway event carried `usage.opencode`/`usage.cost`. */
  readonly gatewayCalls?: number
  /** Sum of gateway-reported actual charges in USD. Zero is meaningful on Go. */
  readonly gatewayCostUsd?: number
  /** Sum of gateway-reported list-price costs in USD. */
  readonly gatewayListCostUsd?: number
  /** Sum of gateway-reported allowance consumption in USD. */
  readonly gatewayAllowanceUsd?: number
  /** Most recently reported billing source (`go`, `go-plus`, `go-teams`, …). */
  readonly billingSource?: string
  /** True when any counted gateway charge was an estimate rather than a charge. */
  readonly gatewayEstimated?: boolean
  /** Tokens the gateway reported as billed, summed across calls. */
  readonly gatewayBilledTokens?: BilledTokenTotals
}

/** One model's share of the since-boot meter. */
export interface MeterModelEntry extends MeterTotals {
  readonly model: string
}

/** The whole since-boot reading. */
export interface GoMeter {
  /** When this process started counting, in epoch milliseconds. */
  readonly sinceMs: number
  /** When this reading was taken, in epoch milliseconds. */
  readonly atMs: number
  readonly totals: MeterTotals
  /** Per-model entries, busiest first. */
  readonly models: readonly MeterModelEntry[]
}

const EMPTY: MeterTotals = {
  calls: 0,
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  totalTokens: 0,
}

/**
 * Fold one call's counts into a running total.
 * @param totals - the accumulator so far.
 * @param usage - the provider's counts for the completed call.
 * @returns the next total.
 */
function sum(previous: number | undefined, next: number | undefined): number | undefined {
  return next === undefined ? previous : (previous ?? 0) + next
}

function add(totals: MeterTotals, usage: TokenUsage, telemetry?: GatewayTelemetry): MeterTotals {
  const inputTokens = totals.inputTokens + usage.inputTokens
  const outputTokens = totals.outputTokens + usage.outputTokens
  const cacheReadTokens = totals.cacheReadTokens + (usage.cacheReadTokens ?? 0)
  const cacheWriteTokens = totals.cacheWriteTokens + (usage.cacheWriteTokens ?? 0)
  const totalTokens = inputTokens + outputTokens + cacheReadTokens + cacheWriteTokens
  // Never folded into `totalTokens`: the provider already counted these inside
  // its output count (see MeterTotals.reasoningTokens).
  const reasoningTokens = (totals.reasoningTokens ?? 0) + (usage.reasoningTokens ?? 0)
  const gatewayCalls = totals.gatewayCalls === undefined && telemetry === undefined
    ? undefined : (totals.gatewayCalls ?? 0) + (telemetry === undefined ? 0 : 1)
  const gatewayCostUsd = sum(totals.gatewayCostUsd, telemetry?.costUsd)
  const gatewayListCostUsd = sum(totals.gatewayListCostUsd, telemetry?.listCostUsd)
  const gatewayAllowanceUsd = sum(totals.gatewayAllowanceUsd, telemetry?.allowanceUsd)
  const billingSource = telemetry?.billingSource ?? totals.billingSource
  const gatewayEstimated = totals.gatewayEstimated === true || telemetry?.estimated === true ? true : undefined
  const nextBilled = telemetry?.billedTokens
  const previousBilled = totals.gatewayBilledTokens
  const billedReasoning = sum(previousBilled?.reasoning, nextBilled?.reasoning)
  const billedCacheRead = sum(previousBilled?.cacheRead, nextBilled?.cacheRead)
  const billedCacheWrite = sum(previousBilled?.cacheWrite, nextBilled?.cacheWrite)
  const gatewayBilledTokens = nextBilled === undefined && previousBilled === undefined
    ? undefined
    : {
        input: sum(previousBilled?.input, nextBilled?.input) ?? 0,
        output: sum(previousBilled?.output, nextBilled?.output) ?? 0,
        ...billedReasoning === undefined ? {} : { reasoning: billedReasoning },
        ...billedCacheRead === undefined ? {} : { cacheRead: billedCacheRead },
        ...billedCacheWrite === undefined ? {} : { cacheWrite: billedCacheWrite },
      }
  return {
    calls: totals.calls + 1,
    inputTokens,
    outputTokens,
    cacheReadTokens,
    cacheWriteTokens,
    // The four counts are disjoint (uncached input, cached input, output), so
    // their sum is the billed total. The provider's own `totalTokens` is not
    // used: it is optional, and mixing the two would double-count a cache read.
    totalTokens,
    ...reasoningTokens > 0 ? { reasoningTokens } : {},
    ...gatewayCalls === undefined ? {} : { gatewayCalls },
    ...gatewayCostUsd === undefined ? {} : { gatewayCostUsd },
    ...gatewayListCostUsd === undefined ? {} : { gatewayListCostUsd },
    ...gatewayAllowanceUsd === undefined ? {} : { gatewayAllowanceUsd },
    ...billingSource === undefined ? {} : { billingSource },
    ...gatewayEstimated === undefined ? {} : { gatewayEstimated },
    ...gatewayBilledTokens === undefined ? {} : { gatewayBilledTokens },
  }
}

/** Accumulates provider-reported usage for the lifetime of one Host process. */
export class UsageMeter {
  private readonly sinceMs = Date.now()
  private totals: MeterTotals = EMPTY
  private readonly byModel = new Map<string, MeterTotals>()

  /**
   * Record one completed call.
   * @param model - the model id the call was made with.
   * @param usage - the provider's own usage for that call.
   */
  record(model: string, usage: TokenUsage, telemetry?: GatewayTelemetry): void {
    this.totals = add(this.totals, usage, telemetry)
    this.byModel.set(model, add(this.byModel.get(model) ?? EMPTY, usage, telemetry))
  }

  /** The current reading, busiest model first. */
  snapshot(now = Date.now()): GoMeter {
    return {
      sinceMs: this.sinceMs,
      atMs: now,
      totals: this.totals,
      models: [...this.byModel.entries()]
        .map(([model, totals]) => ({ model, ...totals }))
        .sort((left, right) => right.totalTokens - left.totalTokens || left.model.localeCompare(right.model)),
    }
  }
}
