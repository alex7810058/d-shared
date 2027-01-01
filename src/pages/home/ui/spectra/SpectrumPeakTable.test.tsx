import {render, screen, within} from '@testing-library/react'
import {expect, test} from 'vitest'

import {SpectrumPeakTable} from './SpectrumPeakTable'

test('выделяет ближайший пик, если несколько пиков попадают в допуск маркера', () => {
    render(
        <SpectrumPeakTable
            peaks={[
                {index: 2, frequencyHz: 0.0004, relativeHeight: 3, description: 'Первый пик'},
                {index: 4, frequencyHz: 0.0008, relativeHeight: 4, description: 'Второй пик'},
            ]}
            leftMarkerHz={0.0008}
            activeMarkerSide="left"
        />,
    )

    const first = screen.getByText('Первый пик').closest('tr')!
    const second = screen.getByText('Второй пик').closest('tr')!
    expect(first).toHaveTextContent('0,0004')
    expect(second).toHaveTextContent('0,0008')
    expect(first).not.toHaveAttribute('data-state', 'selected')
    expect(second).toHaveAttribute('data-state', 'selected')
    expect(within(second).getByText('Левый маркер')).toBeInTheDocument()
})
