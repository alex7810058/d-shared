import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {parseRoutes} from '../../../../api/parsers'
import {parseStandardPreview} from '../../../../api/standard-preview-parser'
import {wireRoute} from '../../../../Tests/fixtures'
import {serverPreviewResponse} from '../../../../Tests/server-preview-fixture'
import {editorMutationRepository} from '../editor-mutation-repository'

afterEach(() => vi.restoreAllMocks())

const route = () =>
    parseStandardPreview(serverPreviewResponse(wireRoute), parseRoutes([wireRoute], 12)[0]!)

test('удаляет временную функцию через положительный транспортный ID, сохраняя остальные ID', async () => {
    const source = route()
    const original = structuredClone(source)
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        const data = request.data as {
            measureRoute: typeof wireRoute
            mutation: {targetItemId: number}
        }
        expect(data.mutation.targetItemId).toBeGreaterThan(0)
        expect(data.measureRoute.items.some((item) => item.id === data.mutation.targetItemId)).toBe(
            true,
        )
        return parse({
            ...serverPreviewResponse(wireRoute),
            routeSemanticSha256: 'A'.repeat(64),
            warnings: ['Предупреждение сервера'],
            measureRoute: {
                ...data.measureRoute,
                items: data.measureRoute.items.filter(
                    (item) => item.id !== data.mutation.targetItemId,
                ),
            },
        })
    })
    const result = await editorMutationRepository.mutate(source, {
        action: 'delete-item',
        targetItemId: -1,
    })
    expect(result.route.items.map((item) => item.id)).toEqual(
        source.items.slice(1).map((item) => item.id),
    )
    expect(result.warnings).toEqual(['Предупреждение сервера'])
    expect(source).toEqual(original)
    expect(request.mock.calls.map(([request]) => request.method)).toEqual([
        apiMethods.std500RouteEditorMutationRequest,
    ])
})

test('принимает пустой результат clear и сохраняет заголовок', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({
            ...serverPreviewResponse(wireRoute),
            routeSemanticSha256: 'B'.repeat(64),
            cleared: true,
            measureRoute: {...wireRoute, items: []},
        }),
    )
    const result = await editorMutationRepository.mutate(route(), {action: 'clear'})
    expect(result.route.items).toEqual([])
    expect(result.cleared).toBe(true)
})

test('clear → add сохраняет обозначение агрегата без подмены заглушкой', async () => {
    const source = route()
    source.items.forEach((item) => {
        item.measurementConfig.standard!.legacyAggregateIdentity = 'PUMP-12'
    })
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        const data = request.data as {measureRoute: typeof wireRoute; mutation: {action: string}}
        return parse({
            ...serverPreviewResponse(wireRoute),
            routeSemanticSha256: 'D'.repeat(64),
            cleared: true,
            measureRoute: {...data.measureRoute, items: []},
        })
    })
    const empty = await editorMutationRepository.mutate(source, {action: 'clear'})
    await editorMutationRepository.mutate(empty.route, {
        action: 'add-fulcrum-standard',
        targetFulcrumNo: 2,
    })
    expect((request.mock.calls[1]![0].data as {mutation: object}).mutation).not.toHaveProperty(
        'legacyAggregateIdentity',
    )
})

test.each([
    {deviceWritePerformed: true},
    {cleared: true},
    {saveMethod: 'putMeasureRoute'},
    {routeSemanticSha256: 'invalid'},
    {measureRoute: {...wireRoute, uid: 99}},
])('отклоняет нарушение контракта %j', async (invalid) => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({
            ...serverPreviewResponse(wireRoute),
            routeSemanticSha256: 'C'.repeat(64),
            ...invalid,
        }),
    )
    await expect(editorMutationRepository.mutate(route(), {action: 'clear'})).rejects.toThrow(
        'ответ редактора',
    )
})

test('возвращает сводку вставки и предупреждение о дублях', async () => {
    const summary = {
        scope: 'fulcrum',
        collisionAction: 'allow-duplicate',
        targetExistingItemCount: 1,
        removedItemCount: 0,
        appendedItemCount: 1,
        duplicateSlotCount: 1,
        saveBlockedByDuplicates: true,
    }
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({
            ...serverPreviewResponse(wireRoute),
            routeSemanticSha256: 'A'.repeat(64),
            warnings: ['STD500_PASTE_DUPLICATE_SLOTS_NOT_SAVABLE'],
            pasteSummary: summary,
        }),
    )
    const source = route()
    const result = await editorMutationRepository.mutate(source, {
        action: 'paste-fulcrum',
        targetFulcrumNo: 1,
        collisionAction: 'allow-duplicate',
        clipboardItems: source.items.map(({raw, ...item}) => ({...raw, ...item})),
    })
    expect(result.pasteSummary).toEqual(summary)
    expect(result.warnings).toContain('STD500_PASTE_DUPLICATE_SLOTS_NOT_SAVABLE')
})

test('отклоняет успешную вставку без обязательной сводки R3.1', async () => {
    const source = route()
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse({
            ...serverPreviewResponse(wireRoute),
            routeSemanticSha256: 'A'.repeat(64),
        }),
    )
    await expect(
        editorMutationRepository.mutate(source, {
            action: 'paste-fulcrum',
            targetFulcrumNo: 2,
            clipboardItems: source.items.map(({raw, ...item}) => ({...raw, ...item})),
        }),
    ).rejects.toThrow('сводк')
})
