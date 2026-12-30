import {beforeEach, expect, test, vi} from 'vitest'

import {
    applyAcousticDelete,
    getAcousticDeleteCapabilities,
    previewAcousticDelete,
    type DeletePlan,
} from './acoustic-delete-repository'

const request = vi.hoisted(() =>
    vi.fn<(request: unknown, parse: (data: unknown) => unknown) => Promise<unknown>>(),
)
vi.mock('@/shared/api', () => ({
    apiIfaces: {diaes: 'diaes'},
    apiMethods: {
        getCapabilities: 'getCapabilities',
        deleteAcousticRecords: 'deleteAcousticRecords',
    },
    diezApi: {request},
}))

beforeEach(() => {
    request.mockReset()
})

test('старый контракт не включает удаление', async () => {
    request.mockImplementation(async (_request, parse) => parse({acousticDeletion: {}}))
    expect(await getAcousticDeleteCapabilities()).toEqual({dates: false, records: false})
})

test('нужна явная полная готовность для каждого режима', async () => {
    request.mockImplementation(async (_request, parse) =>
        parse({
            acousticDeletion: {
                recordsScope: {
                    contractVersion: 1,
                    source: 'savedMeasurements',
                    enabled: true,
                    readyForFrontend: true,
                    applyEnabled: true,
                },
                periodScope: {
                    contractVersion: 1,
                    source: 'savedMeasurements',
                    enabled: true,
                    readyForFrontend: false,
                    applyEnabled: true,
                },
            },
        }),
    )
    expect(await getAcousticDeleteCapabilities()).toEqual({records: true, dates: false})
})

test('preview не принимает план с другой записью', async () => {
    request.mockImplementation(async (_request, parse) =>
        parse({
            contractVersion: 1,
            uid: 3,
            planSha256: 'A'.repeat(64),
            databaseWritePerformed: false,
            records: [{source: 'savedMeasurements', recordKind: 'vector', recordId: 99}],
        }),
    )
    await expect(
        previewAcousticDelete(3, {
            scope: 'records',
            records: [{source: 'savedMeasurements', recordKind: 'vector', recordId: 1}],
        }),
    ).rejects.toThrow('Некорректный план удаления')
})

test('подтверждение должно сообщить об удалении всех записей из плана', async () => {
    const records = [
        {source: 'savedMeasurements', recordKind: 'vector', recordId: 1},
        {source: 'savedMeasurements', recordKind: 'vector', recordId: 2},
    ] as const
    const plan: DeletePlan = {
        contractVersion: 1,
        uid: 3,
        planSha256: 'A'.repeat(64),
        records: [...records],
        databaseWritePerformed: false,
    }
    const apply = () => applyAcousticDelete(3, {scope: 'records', records: [...records]}, plan)
    request.mockImplementationOnce(async (_request, parse) =>
        parse({...plan, databaseWritePerformed: true, physicalCount: 2, deletedCount: 1}),
    )
    await expect(apply()).rejects.toThrow('Некорректный ответ удаления')
    request.mockImplementationOnce(async (_request, parse) =>
        parse({...plan, databaseWritePerformed: true, physicalCount: 3, deletedCount: 3}),
    )
    await expect(apply()).resolves.toMatchObject({deletedCount: 3})
})
