import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {fireEvent, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test} from 'vitest'

import {queryKeys} from '@/shared/api'

import {useSpectraData} from '../../hooks/useSpectraData'
import {useSpectraSelection} from '../../hooks/useSpectraSelection'
import type {AcousticPeriod, AcousticRecord} from '../../model/spectra'
import {MeasurementSelection} from './MeasurementSelection'

test('выбор измерений без действий удаления сохраняет обычный выбор записей', async () => {
    const user = userEvent.setup()
    const queryClient = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
    const period: AcousticPeriod = {
        source: 'archive',
        ts: '2026-11-18T10:00:00.000000Z',
        objectIdKnown: false,
        objectId: null,
    }
    const record: AcousticRecord = {
        source: 'archive',
        recordKind: 'vector',
        recordId: 1,
        pointNo: 1,
        sourcePointNo: 1,
        direction: 2,
        devType: 7,
        acsType: 1,
        acsMode: 1,
        units: 2,
        scale: 0,
        upperFreq: 100,
        lowHigh: 0,
        sourceComment: 'Комментарий записи',
        value: null,
    }
    queryClient.setQueryData(
        queryKeys.home.acousticPeriods(8, '0001-01-01T00:00:00Z', '9999-12-31T23:59:59.999999Z'),
        {pages: [{items: [period], nextOffset: undefined}], pageParams: [0]},
    )
    queryClient.setQueryData(queryKeys.home.acousticRecords(8, period.ts, false, null), [record])
    queryClient.setQueryData(queryKeys.equipment.units, [
        {
            id: 8,
            deleted_at: null,
            name: 'Насос',
            blocks: [],
            shafts: [],
            fulcrums: [],
            transmissions: [],
        },
    ])

    function Example() {
        const data = useSpectraData(8, 'Насос')
        const selection = useSpectraSelection(data.measured.map(({key}) => key))
        return (
            <MeasurementSelection
                name="Насос"
                source="archive"
                onSourceChange={() => undefined}
                data={data}
                selection={selection}
                onActivate={() => undefined}
            />
        )
    }

    render(
        <QueryClientProvider client={queryClient}>
            <Example />
        </QueryClientProvider>,
    )

    const date = within(screen.getByRole('list', {name: 'Даты измерений'})).getByRole('checkbox')
    const measured = within(screen.getByRole('list', {name: 'Измеренные данные'})).getByRole(
        'checkbox',
        {name: /100 Гц/},
    )

    for (const row of [date, measured]) {
        fireEvent.contextMenu(row)
        expect(screen.queryByRole('menuitem', {name: 'Удалить'})).not.toBeInTheDocument()
        fireEvent.keyDown(row, {key: 'F10', shiftKey: true})
        expect(screen.queryByRole('menuitem', {name: 'Удалить'})).not.toBeInTheDocument()
    }

    expect(date).toBeChecked()
    expect(measured).not.toBeChecked()
    await user.click(measured)
    expect(measured).toBeChecked()
    expect(screen.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('Комментарий записи')
})
