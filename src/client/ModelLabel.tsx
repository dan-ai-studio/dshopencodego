/**
 * The model label shown in DSH's shared picker.
 *
 * DSH renders the picker's rows with a native `title={model.name}` tooltip and
 * puts a provider badge beside the name as an inline tag. We take over the
 * label slot to move that badge into the tooltip instead: the list stays plain
 * model names, and hovering one reveals the context window and accepted input
 * types. The badge remains the only channel carrying those two facts into the
 * picker — DSH's catalog model has no context/modality fields of its own.
 *
 * @module @dan-ai-studio/dshopencodego/client/ModelLabel
 */

import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-model-selection/client'

/** Props this occupant adds to the label slot through `inject`. */
export interface ModelLabelInjected {
  readonly getLocale: () => string
}

/** Pick one language out of a badge's localized text. */
function badgeText(
  text: string | { readonly en: string; readonly zh: string },
  language: string,
): string {
  if (typeof text === 'string') return text
  return language.toLowerCase().startsWith('zh') ? text.zh : text.en
}

/**
 * Render a model name whose tooltip carries the catalog badge, when present.
 * @param props - the label slot's owner plus the injected locale hook.
 * @returns the inline label element.
 */
export function ModelLabel({
  model, getLocale,
}: PropsRuntime<'conversation.input.model.label'> & ModelLabelInjected): React.JSX.Element {
  const language = getLocale()
  const title = model.badge === undefined ? model.name : badgeText(model.badge.text, language)
  return <span title={title}>{model.name}</span>
}
