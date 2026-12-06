/**
 * The selector badge a model carries into DSH's shared model picker.
 *
 * DSH's model catalog only renders name plus a provider-authored badge beside
 * it: capacity and modality fields are resolved per-request, not shown in the
 * list. The adapter therefore puts the two facts a person compares at a glance
 * — context window and accepted input types — into a neutral badge, the same
 * way opencode's own picker labels a model. It is display data only: routing,
 * validation, and accounting never read it.
 *
 * @module @dan-ai-studio/dshopencodego/model-badge
 */

import type { LlmModelBadge } from '@deepseek-ai/dsh-llm'
import type { InputModality } from './catalog/metadata.ts'

/** 1_048_576 → "1.0M", 150_400 → "150K", 845 → "845". */
function compactCount(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value >= 10_000_000 ? 0 : 1)}M`
  if (value >= 1_000) return `${Math.round(value / 1_000)}K`
  return String(value)
}

const MODALITY_WORDS: Record<InputModality, { readonly en: string; readonly zh: string }> = {
  text: { en: 'Text', zh: '文本' },
  image: { en: 'Image', zh: '图像' },
  audio: { en: 'Audio', zh: '音频' },
  video: { en: 'Video', zh: '视频' },
  pdf: { en: 'PDF', zh: 'PDF' },
}

/**
 * Build the badge for one listed model.
 * @param contextWindow - the catalog's context capacity, when stated.
 * @param input - accepted input modalities, in display order.
 * @returns the badge when either fact is known; undefined when neither is.
 */
export function modelBadge(
  contextWindow: number | undefined,
  input: readonly InputModality[] | undefined,
): LlmModelBadge | undefined {
  const context = typeof contextWindow === 'number' && contextWindow > 0 ? compactCount(contextWindow) : undefined
  const modalities = input === undefined || input.length === 0 ? undefined : input
  if (context === undefined && modalities === undefined) return undefined
  const en = [context, modalities?.map(modality => MODALITY_WORDS[modality].en).join('/')].filter(Boolean).join(' · ')
  const zh = [context, modalities?.map(modality => MODALITY_WORDS[modality].zh).join('/')].filter(Boolean).join(' · ')
  return { text: { en, zh }, tone: 'neutral' }
}
