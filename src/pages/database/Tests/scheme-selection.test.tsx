import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router'
import {expect, test} from 'vitest'

import {AppProviders} from '@/app/providers'
import {queryClient, queryKeys} from '@/shared/api'
import {DiagnosisScheme} from '@/widgets/home-diagnoses'

import {AggregateSchemes} from '../ui/schemes/AggregateSchemes'

test('выбранный вид схемы сохраняется при переходах между конфигурацией и главной', async () => {
    const unit = {
        id: 12,
        name: 'Насос',
        deleted_at: null,
        blocks: [],
        shafts: [],
        fulcrums: [],
        transmissions: [],
    }
    queryClient.setQueryData(queryKeys.home.aggregateScheme(12), {
        images: {functional: '', cinematic: ''},
        fulcrums: [],
        elements: [],
        texts: [],
    })
    const user = userEvent.setup()
    const config = render(
        <MemoryRouter>
            <AggregateSchemes unit={unit} />
        </MemoryRouter>,
    )
    await user.click(screen.getByRole('tab', {name: 'Кинематическая'}))
    config.unmount()
    const home = render(
        <AppProviders>
            <DiagnosisScheme uid={12} blocks={[]} />
        </AppProviders>,
    )
    expect(
        await screen.findByRole('tab', {name: 'Кинематическая', selected: true}),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('tab', {name: 'Функциональная'}))
    home.unmount()
    const reopened = render(
        <MemoryRouter>
            <AggregateSchemes unit={unit} />
        </MemoryRouter>,
    )
    expect(screen.getByRole('tab', {name: 'Функциональная', selected: true})).toBeInTheDocument()
    reopened.unmount()
    queryClient.clear()
})
