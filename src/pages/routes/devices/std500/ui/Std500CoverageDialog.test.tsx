import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import type {CoverageDecision} from '../api/std500-calculation-change'
import {Std500CoverageDialog} from './Std500CoverageDialog'

test('СТД-3300 показывает подтверждённое сообщение о пределе частоты и даёт продолжить без сигнала', async () => {
    const save = vi.fn<(decision: CoverageDecision) => void>()
    render(
        <Std500CoverageDialog
            family="STD3300"
            coverage={{requiredFrequency: 40000, requiredDuration: 1, canAddSignal: false}}
            staging
            cancel={vi.fn<() => void>()}
            save={save}
        />,
    )
    expect(screen.getByRole('dialog', {name: 'Продолжить добавление?'})).toBeVisible()
    expect(
        screen.getByText(
            'Прибор не поддерживает расчет сигнала 40000 Гц. Максимальная доступная частота - 32000 Гц.',
        ),
    ).toBeVisible()
    await userEvent.click(screen.getByRole('button', {name: 'ОК'}))
    expect(save).toHaveBeenCalledWith('unbound')
})
