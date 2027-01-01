import {afterEach, expect, test, vi} from 'vitest'

import {diagnosisRepository} from '@/entities/diagnosis'
import {diezApi} from '@/shared/api'

import {getTrendDefects, getTrendHistory} from './trends-repository'

const date = '2026-12-10T12:58:07.123456Z'
const records = Array.from({length: 503}, (_, i) => ({
    uid: 1407,
    diagnosticRouteId: 7124,
    id: i + 1,
    date,
    ts: date,
    active: i !== 500,
    legacyDParams: [],
    legacyDiagnosisArchiveStates: [],
}))

afterEach(() => vi.restoreAllMocks())

test.each([true, undefined])(
    'после отмены тренда не запрашивает следующую страницу, active=%s',
    async (active) => {
        const request = vi.spyOn(diezApi, 'request')
        for (const getRows of [getTrendDefects, getTrendHistory]) {
            const controller = new AbortController()
            request.mockClear().mockImplementation(async (_, parse) => {
                controller.abort()
                return parse(records.slice(0, 8).map((row) => ({...row, active})))
            })
            await expect(getRows(1407, date, date, controller.signal)).rejects.toMatchObject({
                name: 'AbortError',
            })
            expect(request).toHaveBeenCalledTimes(1)
        }
    },
)

test('пропускает активный прогноз на границе страницы без потери следующей записи', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        const {afterRunId} = command.data as {afterRunId?: number}
        return parse(
            afterRunId === 8
                ? records.slice(8, 9)
                : [...records.slice(0, 7), {...records[7], isForecast: true}],
        )
    })
    for (const getRows of [getTrendDefects, getTrendHistory]) {
        expect((await getRows(1407, date, date)).map((row) => row.id)).toEqual([
            1, 2, 3, 4, 5, 6, 7, 9,
        ])
    }
})

test('Оба тренда и архив читают все страницы с повтором времени без потери точности', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        const {afterDate, afterRunId, activeOnly, latestFirst, limit} = command.data as {
            afterDate?: string
            afterRunId?: number
            activeOnly?: boolean
            latestFirst: boolean
            limit: number
        }
        expect(afterDate).toBe(afterRunId === undefined ? undefined : date)
        const sorted = latestFirst ? [...records].reverse() : records
        const filtered = sorted.filter((r) => !activeOnly || r.active)
        const offset =
            afterRunId === undefined ? 0 : filtered.findIndex((r) => r.id === afterRunId) + 1
        return parse(filtered.slice(offset, offset + limit))
    })
    for (const getRows of [getTrendDefects, getTrendHistory]) {
        const rows = await getRows(1407, date, date)
        expect(rows.map((r) => r.id)).toEqual(records.filter((r) => r.active).map((r) => r.id))
    }
    const archive = await diagnosisRepository.getHistory(1407)
    expect(archive).toHaveLength(503)
    expect(archive[2]).toMatchObject({id: 501, active: false, diagnosticRouteId: 7124})
    expect(request.mock.calls.length).toBeGreaterThan(3)
})

test('Повтор первой страницы не приводит к бесконечной загрузке', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (request.mock.calls.length > 2) throw new Error('Возможен цикл')
        return parse(records.slice(0, (command.data as {limit: number}).limit))
    })
    await expect(getTrendHistory(1407, date, date)).rejects.toThrow(/Повтор/)
    expect(request).toHaveBeenCalledTimes(2)
})

test('Старый сервер без курсора возвращает прежние 500 записей', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        return parse(
            records
                .slice(0, (command.data as {limit: number}).limit)
                .map((row) => ({...row, active: undefined})),
        )
    })
    expect(await getTrendHistory(1407, date, date)).toHaveLength(500)
    expect(await diagnosisRepository.getHistory(1407)).toHaveLength(500)
    expect(request).toHaveBeenCalledTimes(3)
})
