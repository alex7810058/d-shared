import {expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {diagnosisRepository} from './diagnosis-repository'

test.each([
    ['10:12:34.123456Z', '10:12:34.123Z', '10:12:34.123456Z'],
    ['10:12:34.123456Z', '10:12:35.123Z', '10:12:35.123Z'],
    ['10:12:34.123Z', '10:12:34.123456Z', '10:12:34.123456Z'],
])(
    'подробности диагноза сохраняют микросекунды для спектров при совпадении времени %s и %s',
    async (time, ts, expected) => {
        const request = vi.spyOn(diezApi, 'request')
        try {
            const day = '2026-12-10T'
            const uid = 1407
            const id = 13
            request.mockImplementationOnce(async (_, read) =>
                read([{uid, id, ts: day + ts, result_payload: {legacyStates: []}}]),
            )
            request.mockImplementationOnce(async (_, read) =>
                read([{uid, id, legacyDParams: null}]),
            )
            const archived = await diagnosisRepository.getById(uid, {id, date: day + time})
            expect(archived).toMatchObject({runId: id, date: day + expected})
        } finally {
            request.mockRestore()
        }
    },
)

test.each([
    [{objectId: '05'}, '05'],
    [{ObjectId: '05'}, '05'],
    [{objectId: 5}, '5'],
    [{objectId: 0}, '0'],
] as const)(
    'включает в диагноз объект измерения из протокола архива и полной выдачи %o',
    async (metadata, objectId) => {
        const request = vi.spyOn(diezApi, 'request')
        try {
            const date = '2026-12-10T12:58:07.000000Z'
            const uid = 1407
            const id = 13
            const resultPayload = {legacyStates: []}
            request.mockImplementationOnce(async (_, read) =>
                read([
                    {
                        uid,
                        id,
                        ts: date,
                        result_payload: resultPayload,
                        protocol_metadata: JSON.stringify(metadata),
                    },
                ]),
            )
            request.mockImplementationOnce(async (_, read) =>
                read([{uid, id, legacyDParams: null}]),
            )
            const archived = await diagnosisRepository.getById(uid, {id, date})
            expect(archived).toMatchObject({objectId})
            request.mockRejectedValueOnce(new Error('Краткая выдача недоступна'))
            request.mockImplementationOnce(async (_, read) =>
                read([{uid, id, date, technical: {resultPayload, protocolMetadata: metadata}}]),
            )
            await expect(diagnosisRepository.getLatest(uid)).resolves.toMatchObject({objectId})
        } finally {
            request.mockRestore()
        }
    },
)
test('резервное чтение последнего диагноза сохраняет ID для отчёта', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockRejectedValueOnce(new Error('Нет краткой выдачи'))
    try {
        request.mockImplementationOnce(async (_, read) =>
            read([
                {
                    id: '46',
                    uid: 1407,
                    date: '2026-04-04T00:00:00Z',
                    technical: {resultPayload: {legacyStates: [], states: []}},
                },
            ]),
        )
        expect(await diagnosisRepository.getLatest(1407)).toMatchObject({runId: 46})
    } finally {
        request.mockRestore()
    }
})

test('при открытии последнего диагноза оба запроса исключают прогнозы, архив остаётся полным', async () => {
    const request = vi.spyOn(diezApi, 'request')
    try {
        request.mockRejectedValueOnce(new Error('Краткая выдача недоступна'))
        request.mockImplementation(async (_, read) => read([]))
        await diagnosisRepository.getLatest(1407)
        await diagnosisRepository.getHistory(1407)
        const date = '2026-12-10T12:58:07.000000Z'
        await diagnosisRepository.getHistory(1407, date, 7124)
        const commands = request.mock.calls.map(([command]) => command)
        const data = expect.objectContaining({uid: 1407, latestDiagnosisOnly: true, limit: 1})
        expect(commands[0]).toMatchObject({method: apiMethods.queryDiagnosticRuns, data})
        expect(commands[1]).toMatchObject({method: apiMethods.getDiagnosisHistory, data})
        expect(commands[2]?.data).not.toHaveProperty('latestDiagnosisOnly')
        expect(commands[3]?.data).toMatchObject({
            uid: 1407,
            diagnosticRouteId: 7124,
            latestDiagnosisOnly: true,
            limit: 1,
            from: date,
            till: date,
        })
    } finally {
        request.mockRestore()
    }
})
