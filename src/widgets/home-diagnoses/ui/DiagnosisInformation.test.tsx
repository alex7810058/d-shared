import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render, renderHook, screen, waitFor} from '@testing-library/react'
import {afterEach, expect, test, vi} from 'vitest'

import {diagnosisRepository} from '@/entities/diagnosis'
import {diezApi, queryKeys} from '@/shared/api'

import {useDiagnosis} from '../hooks/useDiagnosis'
import {DiagnosisPanel} from './DiagnosisPanel'

const date = '2026-11-26T12:08:39Z'

function show(missingSummary: unknown) {
    const result = {
        legacyStates: [],
        states: [],
        summary: {inputMissingCount: 1},
        missingSummary,
    }
    vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_, read) =>
        read([{uid: 2, id: 8, ts: date, result_payload: result}]),
    )
    vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_, read) =>
        read([{uid: 2, id: 8, legacyDParams: null}]),
    )
    render(
        <QueryClientProvider client={new QueryClient()}>
            <DiagnosisPanel uid={2} run={{date, id: 8}} />
        </QueryClientProvider>,
    )
    return screen.findByRole('button', {name: 'Информация'})
}

afterEach(() => {
    vi.restoreAllMocks()
})

test('кнопка недоступна при подтверждённой пустой сводке, даже если общий ответ неполный', async () => {
    expect(await show({complete: true, items: []})).toBeDisabled()
})

test('если причина неизвестна, переключение фильтра не меняет пояснение', async () => {
    const info = await show({complete: false, items: []})
    fireEvent.click(screen.getByText('Нет данных'))
    fireEvent.click(info)
    expect(screen.getByText('Для части параметров причина не сохранена')).toBeVisible()
})

test('при ошибке полного чтения сводка не подменяется краткими сведениями', async () => {
    const client = new QueryClient()
    vi.spyOn(diagnosisRepository, 'getLatest').mockResolvedValue({
        runId: 8,
        date,
        partial: true,
        blocks: [],
        information: [{title: 'Краткий ответ', params: [], comment: null}],
    })
    vi.spyOn(diagnosisRepository, 'getById').mockRejectedValue(new Error('Ошибка чтения'))
    vi.spyOn(diagnosisRepository, 'getHistory').mockResolvedValue([])
    vi.spyOn(diagnosisRepository, 'getVibrationMeasurements').mockResolvedValue([])
    const {result} = renderHook(() => useDiagnosis(2), {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    await waitFor(() => expect(result.current.detailsError).toBe(true))
    expect(result.current.information).toEqual([])
})

function openArchive(explicit: boolean) {
    const client = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
    const run = {id: 8, date}
    const snapshot = {runId: 8, date, blocks: [], spinFrequencies: {1: 25}}
    client.setQueryData(queryKeys.home.latestDiagnosis(2), snapshot)
    client.setQueryData(queryKeys.home.diagnosisRun(2, 8), snapshot)
    client.setQueryData(queryKeys.home.diagnosisHistory(2), [run])
    client.setQueryData(queryKeys.home.vibrationMeasurements(2), [])
    const hook = renderHook(
        (revision) =>
            useDiagnosis(2, undefined, revision === 0 && explicit ? run : undefined, revision),
        {
            initialProps: 0,
            wrapper: ({children}) => (
                <QueryClientProvider client={client}>{children}</QueryClientProvider>
            ),
        },
    )
    return {...hook, client, run}
}

test.each([true, false])(
    'Если после перенумерации диагноз не перечитан, схема исключает старые адреса (явный выбор %s)',
    async (explicit) => {
        const {result, client} = openArchive(explicit)
        const queryKey = queryKeys.home.diagnosisRun(2, 8)
        const previous = client.getQueryData(queryKey)
        expect(result.current.schemeData).toEqual(previous)
        vi.spyOn(diagnosisRepository, 'getById').mockRejectedValue(new Error('Ошибка чтения'))
        await act(async () => {
            await client.invalidateQueries({queryKey})
        })
        await waitFor(() => expect(result.current.schemeData).toBeUndefined())
        expect(client.getQueryData(queryKey)).toEqual(previous)
        expect(result.current.schemeReady).toBe(false)
        act(() => {
            client.setQueryData(queryKey, {runId: 8, date, blocks: [], spinFrequencies: {2: 25}})
        })
        await waitFor(() => expect(result.current.schemeReady).toBe(true))
        expect(result.current.schemeData?.spinFrequencies).toEqual({2: 25})
    },
)

test('Завершение записи комментария старого диагноза не отменяет выбор нового расчёта', async () => {
    const {result, rerender, run} = openArchive(true)
    act(() => result.current.setOpen(true))
    expect(result.current.editor.selected).toEqual(run)
    let finish!: (ok: boolean) => void
    const saving = new Promise<boolean>((resolve) => {
        finish = resolve
    })
    vi.spyOn(result.current.editor, 'save').mockReturnValue(saving)
    const confirmed = result.current.confirm()
    rerender(1)
    expect(result.current.selected).toBeNull()
    await act(async () => {
        finish(true)
        await confirmed
    })
    expect(result.current.selected).toBeNull()
})
