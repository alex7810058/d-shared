import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {reconcileNewRoute, RouteSaveUncertainError} from '../../../../api/route-save'
import {routesRepository} from '../../../../api/routes-repository'
import {parseStandardPreview} from '../../../../api/standard-preview-parser'
import {wireRoute} from '../../../../Tests/fixtures'
import {serverPreviewResponse} from '../../../../Tests/server-preview-fixture'
import {emptyStd500Route} from '../../../../utils/standard-preview'
import {editorRouteSnapshot, parseEditorMutation} from '../editor-mutation-repository'

afterEach(() => vi.restoreAllMocks())
const capabilities = {
    std500: true,
    directions: ['Vert', 'Horz', 'Axial'],
    modes: ['Ordinary', 'Rounded'],
}
const newDraft = () => {
    const empty = emptyStd500Route(12, 17)
    return parseStandardPreview(serverPreviewResponse(empty.raw, [1]), empty)
}

test.each([
    {routeIdMap: null},
    {deviceWritePerformed: true},
    {saveIsUpload: true},
    {itemIdMap: {}},
    {itemIdMap: {'-1': 101, '-2': 101, '-3': 101, '-4': 101, '-5': 101}},
])('не подтверждает запись с некорректной картой ID или отчётом %j', async (patch) => {
    const draft = newDraft()
    const spy = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) =>
        parse(
            request.method === apiMethods.std500RouteSaveRequest
                ? {
                      routeContractVersion: 1,
                      measureRoutesSaved: 1,
                      measureRouteItemsSaved: 5,
                      routeIdMap: {'-1': 99},
                      itemIdMap: {'-1': 101, '-2': 102, '-3': 103, '-4': 104, '-5': 105},
                      deviceWritePerformed: false,
                      saveIsUpload: false,
                      ...patch,
                  }
                : [],
        ),
    )
    await expect(routesRepository.save(draft, draft, capabilities)).rejects.toBeInstanceOf(
        RouteSaveUncertainError,
    )
    expect(spy).toHaveBeenCalledTimes(2)
})

test('сверка неизвестного создания отвергает отсутствующие, прежние и неоднозначные совпадения', () => {
    const draft = newDraft()
    const saved = {...draft, id: 99, items: draft.items.map((item, i) => ({...item, id: 101 + i}))}
    expect(() => reconcileNewRoute([], new RouteSaveUncertainError([], draft, null))).toThrow(
        'однозначно',
    )
    expect(() =>
        reconcileNewRoute([saved], new RouteSaveUncertainError([99], draft, null)),
    ).toThrow('однозначно')
    expect(() =>
        reconcileNewRoute(
            [saved, {...saved, id: 100}],
            new RouteSaveUncertainError([], draft, null),
        ),
    ).toThrow('однозначно')
})

test('первое сохранение черновика проверяет routeIdMap, itemIdMap и повторное чтение', async () => {
    const draft = newDraft()
    let persisted: unknown[] = []
    const spy = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method !== apiMethods.std500RouteSaveRequest) return parse(persisted)
        const shape = (request.data as {measureRoute: typeof wireRoute}).measureRoute
        const itemIdMap = Object.fromEntries(shape.items.map((item, i) => [item.id, 101 + i]))
        persisted = [
            {
                ...shape,
                id: 99,
                routeContractVersion: 5,
                items: shape.items.map((item) => ({...item, id: itemIdMap[item.id]})),
            },
        ]
        return parse({
            routeContractVersion: 1,
            measureRoutesSaved: 1,
            measureRouteItemsSaved: shape.items.length,
            routeIdMap: {'-1': 99},
            itemIdMap,
            deviceWritePerformed: false,
            saveIsUpload: false,
        })
    })
    const result = await routesRepository.save(draft, draft, capabilities)
    expect(result.id).toBe(99)
    expect(result.savedItemIds[-1]).toBe(101)
    expect(spy.mock.calls.map(([request]) => request.method)).toEqual([
        apiMethods.getMeasureRoutes,
        apiMethods.std500RouteSaveRequest,
        apiMethods.getMeasureRoutes,
    ])
})

test('передаёт источник длинного имени из редактора в Save и подтверждает запись без него', async () => {
    const base = emptyStd500Route(12, 17)
    const preview = serverPreviewResponse(base.raw, [1])
    const item = preview.measureRoute.items[0]!
    const displayName = 'Длинное историческое название'
    const copy = {
        ...item,
        std500CopiedDisplayNameSourceId: 71,
        measurementConfig: {standard: {...item.measurementConfig.standard, displayName}},
    }
    const draft = parseEditorMutation(
        {
            ...preview,
            routeSemanticSha256: 'A'.repeat(64),
            measureRoute: {...preview.measureRoute, items: [copy]},
        },
        base,
    ).route
    expect(editorRouteSnapshot(draft).items[0]).toMatchObject({std500CopiedDisplayNameSourceId: 71})
    let persisted: unknown[] = []
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method !== apiMethods.std500RouteSaveRequest) return parse(persisted)
        const shape = (request.data as {measureRoute: {items: (typeof copy)[]}}).measureRoute
        expect(shape.items[0]).toMatchObject({std500CopiedDisplayNameSourceId: 71})
        persisted = [
            {
                ...shape,
                id: 99,
                routeContractVersion: 5,
                items: [{...item, id: 101, measurementConfig: copy.measurementConfig}],
            },
        ]
        return parse({
            routeContractVersion: 1,
            measureRoutesSaved: 1,
            measureRouteItemsSaved: 1,
            routeIdMap: {'-1': 99},
            itemIdMap: {'-1': 101},
            deviceWritePerformed: false,
            saveIsUpload: false,
        })
    })
    const result = await routesRepository.save(base, draft, capabilities)
    expect(result.items[0]?.measurementConfig.standard?.displayName).toBe(displayName)
    expect(result.items[0]).not.toHaveProperty('std500CopiedDisplayNameSourceId')
})

test('новый основной не создаётся поверх появившегося определения', async () => {
    const draft = newDraft()
    const spy = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse([{...wireRoute, id: 100}]))
    await expect(routesRepository.save(draft, draft, capabilities)).rejects.toThrow(
        'Маршрут этого вида уже есть в списке',
    )
    expect(spy).toHaveBeenCalledTimes(1)
})

test('пустой маршрут СТД-500 сохраняется как явная очистка определения', async () => {
    const draft = newDraft()
    const generated = serverPreviewResponse(draft.raw, [1]).measureRoute
    const wire = {
        ...draft.raw,
        id: 8,
        items: generated.items.map((item, i) => ({...item, id: 81 + i})),
    }
    const {parseRoutes} = await import('../../../../api/parsers')
    const base = parseRoutes([wire], 12)[0]!
    let persisted = wire
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method !== apiMethods.std500RouteSaveRequest) return parse([persisted])
        persisted = {...wire, items: []}
        return parse({
            routeContractVersion: 1,
            measureRoutesSaved: 1,
            measureRouteItemsSaved: 0,
            deviceWritePerformed: false,
            saveIsUpload: false,
        })
    })
    expect((await routesRepository.save(base, {...base, items: []}, capabilities)).items).toEqual(
        [],
    )
})
