/** The picker badge states a model's context and accepted inputs, display-only. */

import { describe, expect, it } from 'vitest'
import { modelBadge } from '../src/model-badge.ts'

describe('modelBadge', () => {
  it('shows context and modalities in both languages', () => {
    const badge = modelBadge(1_048_576, ['text', 'image'])
    expect(badge).toEqual({
      text: { en: '1.0M · Text/Image', zh: '1.0M · 文本/图像' },
      tone: 'neutral',
    })
  })

  it('shows either fact alone', () => {
    expect(modelBadge(200_000, undefined)?.text).toEqual({ en: '200K', zh: '200K' })
    expect(modelBadge(undefined, ['text'])?.text).toEqual({ en: 'Text', zh: '文本' })
  })

  it('stays absent when neither fact is known', () => {
    expect(modelBadge(undefined, undefined)).toBeUndefined()
    expect(modelBadge(undefined, [])).toBeUndefined()
    expect(modelBadge(0, [])).toBeUndefined()
  })
})
