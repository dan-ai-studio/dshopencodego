// @vitest-environment jsdom
/** The picker label stays a plain name; context and types live in its tooltip. */

import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { ModelLabel } from '../src/client/ModelLabel.tsx'

afterEach(cleanup)

function label(
  badge: { readonly text: string | { readonly en: string; readonly zh: string }; readonly tone: 'neutral' } | undefined,
  language = 'en',
): HTMLElement {
  const props = {
    provider: { id: 'opencode-go', name: 'OpenCode Go' },
    model: { id: 'hy4', name: 'Hy4 flash', ...(badge === undefined ? {} : { badge }) },
    placement: 'option',
    selected: false,
    getLocale: () => language,
  } as unknown as Parameters<typeof ModelLabel>[0]
  render(<ModelLabel {...props} />)
  return screen.getByText('Hy4 flash')
}

describe('ModelLabel', () => {
  it('shows the badge text in the tooltip, not inline', () => {
    const node = label({ text: { en: '1.0M · Text/Image', zh: '1.0M · 文本/图像' }, tone: 'neutral' })
    expect(node.getAttribute('title')).toBe('1.0M · Text/Image')
    expect(node.textContent).toBe('Hy4 flash')
  })

  it('selects the Chinese text for a zh locale', () => {
    expect(label({ text: { en: '1.0M · Text', zh: '1.0M · 文本' }, tone: 'neutral' }, 'zh-CN').getAttribute('title'))
      .toBe('1.0M · 文本')
  })

  it('falls back to the model name when there is no badge', () => {
    expect(label(undefined).getAttribute('title')).toBe('Hy4 flash')
  })
})
