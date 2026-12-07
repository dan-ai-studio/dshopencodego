// @vitest-environment jsdom
/**
 * The sidebar occupant: it contributes one glyph at the size the sidebar asks
 * for, and nothing else.
 */
import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { RequestLogPanelIcon } from '../src/client/RequestLogPanelIcon.tsx'

describe('RequestLogPanelIcon', () => {
  it('renders the log glyph at the requested size', () => {
    const Icon = RequestLogPanelIcon as unknown as (props: { size: number }) => ReactElement
    const view = render(<Icon size={18} />)
    const icon = view.container.querySelector('[data-stub-icon="data"]')
    expect(icon).not.toBeNull()
    expect(icon!.getAttribute('data-size')).toBe('18')
  })
})
