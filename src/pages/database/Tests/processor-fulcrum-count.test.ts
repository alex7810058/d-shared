import {QueryClient} from '@tanstack/react-query'
import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi, queryClient} from '@/shared/api'

import {processorFulcrumWarning} from '../api/processor-fulcrums'
import {processorFulcrumCount} from '../utils/processor-fulcrum-count'
import {editorCard} from './fixtures/etalon-editor'

function ruleSet(count = 3) {
    const locators = Array.from({length: count}, (_, logicalFulcrumIndex) => ({
        logicalFulcrumIndex,
    }))
    return {
        contractVersion: 1 as const,
        catalogItemId: 42,
        catalogCard: {},
        linkOrigin: 'legacy-single' as const,
        sourceIds: [20],
        shaParityVerified: true,
        rules: [
            {
                sourceId: 20,
                name: 'Износ',
                associations: [{locators}, {locators: locators.slice(0, 1)}],
            },
        ],
    }
}
const result = ruleSet()
afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})
test('считает уникальные позиции и отклоняет пропуски и выход за пределы правила', () => {
    const defect = {id: 'd', diag_state_id: 42}
    expect(processorFulcrumCount(result, defect)).toBe(3)
    expect(processorFulcrumCount(ruleSet(0), defect)).toBe(0)
    expect(processorFulcrumCount(ruleSet(41), defect)).toBeNull()
    const gap = ruleSet()
    gap.rules[0]!.associations[0]!.locators.splice(1, 1)
    expect(processorFulcrumCount(gap, defect)).toBeNull()
    expect(processorFulcrumCount({...result, shaParityVerified: false}, defect)).toBeNull()
    expect(processorFulcrumCount({...result, catalogItemId: 43}, defect)).toBeNull()
})

test('проверяет число опор и отдельно сообщает о неподтверждённом процессоре', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async ({data}, parse) => {
        if ((data as {catalogItemId?: number}).catalogItemId === 42) return parse(result)
        throw Error('DIAG_DEFECT_CATALOG_BINDING_UNVERIFIED')
    })
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
    const warning = await processorFulcrumWarning(client, {
        id: 'd',
        name: 'Износ',
        diag_state_id: 42,
        fulcrumIds: ['f1', 'f2'],
    })
    expect(warning).toBe('Для дефекта «Износ» нужно 3 опоры, выбрано 2.')
    await expect(processorFulcrumWarning(client, {id: 'x', diag_state_id: 99})).resolves.toBe(
        'Не удалось проверить количество опор.',
    )
    await expect(processorFulcrumWarning(client, {id: 'no-rule'})).resolves.toBe(
        'Не удалось проверить количество опор.',
    )
    expect(request).toHaveBeenCalledTimes(2)
    expect(request.mock.calls[0]?.[0]).toMatchObject({
        method: apiMethods.getReferenceDefectCardRules,
        data: {catalogItemId: 42},
    })
    client.clear()
})

test('повторно использует ответ для другого дефекта с тем же правилом', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_args, parse) => parse(result))

    await expect(
        processorFulcrumWarning(queryClient, {
            id: 'd1',
            diag_state_id: 42,
            fulcrumIds: ['f1', 'f2', 'f3'],
        }),
    ).resolves.toBeUndefined()
    await expect(
        processorFulcrumWarning(queryClient, {
            id: 'd2',
            diag_state_id: 42,
            fulcrumIds: ['f1'],
        }),
    ).resolves.toBe('Для дефекта d2 нужно 3 опоры, выбрано 1.')
    expect(request).toHaveBeenCalledTimes(1)
})

test.each([
    [1, 'Для дефекта d нужна 1 опора, выбрано 0.'],
    [3, 'Для дефекта d нужно 3 опоры, выбрано 0.'],
    [5, 'Для дефекта d нужно 5 опор, выбрано 0.'],
])('показывает нужное количество опор %i, если опоры не выбраны', async (count, warning) => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_args, parse) => parse(ruleSet(count)))
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
    await expect(processorFulcrumWarning(client, {id: 'd', diag_state_id: 42})).resolves.toBe(
        warning,
    )
    client.clear()
})

const version = 'A'.repeat(64)
const recovered = {
    id: 'working',
    nativeWorkingDsId: 'working',
    diag_state_id: '624',
    processorSourceId: 29,
    processorSourceSha256: version,
    fulcrumIds: ['f2', 'f3'],
}
const locators = [0, 1].map((logicalFulcrumIndex) => ({
    referenceParameterId: 799,
    logicalFulcrumIndex,
}))
const card = {
    contractVersion: 1,
    catalogItemId: 624,
    catalogCard: {id: 624},
    linkOrigin: 'explicit',
    graphSemanticSha256: version,
    shaParityVerified: true,
    sourceIds: [29],
    rules: [{name: 'Дефект', sourceId: 29, associations: [{locators}]}],
}
test('для восстановленного назначения сверяет правило, версию и позиции ДП по сохранённой связи', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) => parse(card))
    await expect(processorFulcrumWarning(queryClient, recovered)).resolves.toBeUndefined()
    expect(request.mock.calls[0]?.[0]).toMatchObject({
        method: apiMethods.getReferenceDefectCardRules,
        data: {catalogItemId: 624},
    })
    await expect(
        processorFulcrumWarning(queryClient, {...recovered, fulcrumIds: ['f3']}),
    ).resolves.toMatch(/нужно 2 опоры/)
    for (const patch of [
        {processorSourceId: 30},
        {nativeWorkingDsId: 'other'},
        {processorSourceSha256: 'B'.repeat(64)},
        {nativeAssignmentRemoved: true},
    ]) {
        await expect(
            processorFulcrumWarning(queryClient, {...recovered, ...patch}),
        ).resolves.toMatch(/Не удалось проверить/)
    }
    expect(request).toHaveBeenCalledTimes(1)
})
test('в открытом эталоне сверяет смену версии и считает опоры из текущей правки', async () => {
    const toSha256 = 'B'.repeat(64)
    const standard = editorCard()
    standard.snapshot.defects = [recovered]
    const change = {id: recovered.id, processorSourceId: 29, fromSha256: version, toSha256}
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) =>
        parse(
            args.method === apiMethods.getEtalon
                ? {...standard, assignmentVersionChanges: [change]}
                : {...card, graphSemanticSha256: toSha256},
        ),
    )
    const check = () =>
        processorFulcrumWarning(queryClient, {...recovered, fulcrumIds: ['f2']}, {standard})
    await expect(check()).resolves.toMatch(/нужно 2 опоры/)
    change.processorSourceId = 30
    await expect(check()).resolves.toMatch(/Не удалось проверить/)
})

test('перечитывает старый ответ из кэша при открытии подтверждённого эталона', async () => {
    const toSha256 = 'B'.repeat(64)
    const standard = editorCard()
    standard.snapshot.defects = [recovered]
    const change = {id: recovered.id, processorSourceId: 29, fromSha256: version, toSha256}
    Object.assign(standard, {assignmentVersionChanges: [change]})
    vi.spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_, parse) => parse(card))
        .mockImplementation(async (args, parse) =>
            parse(
                args.method === apiMethods.getEtalon
                    ? standard
                    : {...card, graphSemanticSha256: toSha256},
            ),
        )
    await processorFulcrumWarning(queryClient, recovered)
    await expect(
        processorFulcrumWarning(
            queryClient,
            {...recovered, processorSourceSha256: toSha256},
            {standard},
        ),
    ).resolves.toBeUndefined()
})

test('после открытия агрегата обновляет старую карточку из кэша и сохраняет проверку версии', async () => {
    const toSha256 = 'B'.repeat(64)
    const original = {...recovered, processorSourceSha256: toSha256}
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_, parse) => parse(card))
        .mockImplementation(async (_, parse) => parse({...card, graphSemanticSha256: toSha256}))
    await processorFulcrumWarning(queryClient, recovered)
    await expect(
        processorFulcrumWarning(queryClient, original, {original}),
    ).resolves.toBeUndefined()
    expect(request).toHaveBeenCalledTimes(2)
    await expect(processorFulcrumWarning(queryClient, recovered, {original})).resolves.toMatch(
        /Не удалось проверить/,
    )
})

test('сравнивает контрольные суммы правила без учёта регистра', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) => parse(card))
    await expect(
        processorFulcrumWarning(queryClient, {
            ...recovered,
            processorSourceSha256: version.toLowerCase(),
        }),
    ).resolves.toBeUndefined()
})

test('не запрашивает правило для снятого назначения без служебных полей', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) => parse(card))
    await expect(
        processorFulcrumWarning(queryClient, {
            id: 'removed',
            diag_state_id: 624,
            nativeAssignmentRemoved: true,
        }),
    ).resolves.toBeUndefined()
    expect(request).not.toHaveBeenCalled()
})

test('не подбирает правило по имени при нескольких связях карточки', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({
            ...card,
            sourceIds: [29, 30],
            rules: [...card.rules, {...card.rules[0], sourceId: 30}],
        }),
    )
    await expect(
        processorFulcrumWarning(queryClient, {
            id: 'x',
            diag_state_id: 624,
            name: 'Дефект',
            fulcrumIds: ['f2', 'f3'],
        }),
    ).resolves.toMatch(/Не удалось проверить/)
})
