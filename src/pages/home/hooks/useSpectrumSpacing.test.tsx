import {fireEvent, render, screen} from '@testing-library/react'
import {expect, test} from 'vitest'

import {useSpectrumSpacing} from './useSpectrumSpacing'

function SpacingHarness() {
    const {spacing, setSpacing, spacingShortcut} = useSpectrumSpacing(true)
    return (
        <>
            <output aria-label="Шаг">{spacing}</output>
            <button onClick={() => setSpacing(3)}>Три</button>
            <button onClick={() => setSpacing(50)}>Пятьдесят</button>
            {/* oxlint-disable jsx-a11y/prefer-tag-over-role -- Условный график принимает те же клавиши, что и canvas. */}
            <div
                role="slider"
                tabIndex={0}
                aria-label="График"
                aria-valuemin={0}
                aria-valuemax={1}
                aria-valuenow={0}
                onKeyDown={spacingShortcut}
            />
            {/* oxlint-enable jsx-a11y/prefer-tag-over-role */}
        </>
    )
}

test('заданный нечётный шаг сохраняется и меняется клавишами на два в пределах 2–50', () => {
    render(<SpacingHarness />)
    const value = screen.getByLabelText('Шаг')
    const slider = screen.getByRole('slider', {name: 'График'})
    fireEvent.click(screen.getByRole('button', {name: 'Три'}))
    expect(value).toHaveTextContent('3')
    fireEvent.keyDown(slider, {key: 'ArrowUp', shiftKey: true})
    expect(value).toHaveTextContent('5')
    fireEvent.keyDown(slider, {key: 'ArrowDown', shiftKey: true})
    expect(value).toHaveTextContent('3')
    fireEvent.keyDown(slider, {key: 'ArrowUp', shiftKey: true, ctrlKey: true})
    expect(value).toHaveTextContent('3')
    fireEvent.keyDown(slider, {key: 'ArrowDown', shiftKey: true})
    expect(value).toHaveTextContent('2')
    fireEvent.keyDown(slider, {key: 'ArrowDown', shiftKey: true})
    expect(value).toHaveTextContent('2')
    fireEvent.click(screen.getByRole('button', {name: 'Пятьдесят'}))
    fireEvent.keyDown(slider, {key: 'ArrowUp', shiftKey: true})
    expect(value).toHaveTextContent('50')
})
