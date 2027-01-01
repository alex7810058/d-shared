import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {diagnosisRepository} from '@/entities/diagnosis'
import {apiMethods, diezApi} from '@/shared/api'

import {DiagnosisPanel} from './DiagnosisPanel'

afterEach(() => vi.restoreAllMocks())

test('при совпадении времени открывает прогноз по номеру и оставляет обычный диагноз в архиве', async () => {
    const user = userEvent.setup()
    const date = '2026-12-28T00:00:00.000000Z'
    const run = {date, diagnosticRouteId: 7, id: 21, active: true, isForecast: true}
    vi.spyOn(diagnosisRepository, 'getLatest').mockResolvedValue(null)
    vi.spyOn(diagnosisRepository, 'getHistory').mockResolvedValue([run, {id: 20, date}])
    vi.spyOn(diagnosisRepository, 'getVibrationMeasurements').mockResolvedValue([])
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, read) => {
        if (args.method !== apiMethods.getDiagnosisHistory) return read([])
        return read([
            {
                uid: 8,
                ...run,
                comment: 'Прогноз из архива',
                technical: {
                    resultPayload: {
                        dateForecast: {status: 'Predicted'},
                        legacyStates: [],
                        legacyDiagnosisArchiveStates: [],
                    },
                },
            },
        ])
    })
    render(
        <QueryClientProvider client={new QueryClient({defaultOptions: {queries: {retry: false}}})}>
            <DiagnosisPanel uid={8} />
        </QueryClientProvider>,
    )
    await user.click(screen.getByRole('button', {name: 'Просмотреть диагноз за другую дату'}))
    const dialog = within(await screen.findByRole('dialog'))
    expect(await dialog.findByRole('button', {name: /№ 20$/})).toBeVisible()
    await user.click(dialog.getByRole('button', {name: /Прогноз .*№ 21$/}))
    expect(dialog.queryByRole('checkbox', {name: 'Активен'})).not.toBeInTheDocument()
    await user.click(dialog.getByRole('button', {name: 'Ок'}))
    expect(await screen.findByText('Прогноз из архива')).toBeVisible()
    expect(screen.getByRole('heading', {name: /Прогноз на/})).toBeVisible()
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            method: apiMethods.getDiagnosisHistory,
            data: expect.objectContaining({runId: 21}),
        }),
        expect.any(Function),
    )
})
