import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {wireRoute} from '../../Tests/fixtures'
import {unitWithoutNumbers, unitWithNumbers} from '../../Tests/fulcrum-fixture'
import {serverPreviewResponse} from '../../Tests/server-preview-fixture'
import {parseRoutes} from '../parsers'
import {standardPreviewRepository} from '../standard-preview-repository'

afterEach(() => vi.restoreAllMocks())

test('после чтения опор без number вызывает генератор с восстановленными номерами', async () => {
    const base = parseRoutes([{...wireRoute, uid: 1356}], 1356)[0]!
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.getList) return parse([unitWithoutNumbers])
        return parse(
            serverPreviewResponse(
                (request.data as {measureRoute: Record<string, never>}).measureRoute,
            ),
        )
    })
    await standardPreviewRepository.generate(base)
    expect((request.mock.calls[1]![0].data as {mutation: object}).mutation).not.toHaveProperty(
        'legacyAggregateIdentity',
    )
    expect(request.mock.calls.map(([row]) => row.method)).toEqual([
        apiMethods.getList,
        apiMethods.std500RouteEditorMutationRequest,
    ])
    expect(request.mock.calls[1]![0].data).toMatchObject({
        mutation: {fulcrumNumbers: [1, 2]},
    })
})

test('получает готовый черновик от сервера, передавая опоры и временное обозначение', async () => {
    const base = parseRoutes([wireRoute], 12)[0]!
    const original = structuredClone(base)
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.getList) return parse([unitWithNumbers(12, [3, 1])])
        const data = request.data as {measureRoute: Record<string, never>}
        return parse(serverPreviewResponse(data.measureRoute))
    })
    const result = await standardPreviewRepository.generate(base)
    expect(result.items).toHaveLength(10)
    expect(result.items[0]!.measurementConfig.standard!.comment).toBe('Сформировано сервером')
    expect(base).toEqual(original)
    expect(request.mock.calls.map(([row]) => row.method)).toEqual([
        apiMethods.getList,
        apiMethods.std500RouteEditorMutationRequest,
    ])
    expect(request.mock.calls[1]![0].data).toMatchObject({
        measureRoute: {id: 8, uid: 12, routeTypeId: 17},
        mutation: {
            action: 'replace-standard-route',
            routeKind: 'MAIN',
            fulcrumNumbers: [1, 3],
        },
    })
})

test('формирует стандартный маршрут для смешанного состава с опорой без вала', async () => {
    const base = parseRoutes([wireRoute], 12)[0]!
    const linked = unitWithNumbers(12, [1, 2])
    const unit = {
        ...linked,
        fulcrums: [...linked.fulcrums, {id: 'unlinked', block: 'block', shaft: '', number: 3}],
    }
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (row, parse) => {
        if (row.method === apiMethods.getList) return parse([unit])
        return parse(
            serverPreviewResponse(
                (row.data as {measureRoute: Record<string, never>}).measureRoute,
                [1, 2, 3],
            ),
        )
    })
    const result = await standardPreviewRepository.generate(base)
    expect(result.items).toHaveLength(15)
    expect(result.items.some((item) => item.measurementConfig.standard?.fulcrumNo === 3)).toBe(true)
    expect(request.mock.calls[1]![0].data).toMatchObject({
        mutation: {action: 'replace-standard-route', fulcrumNumbers: [1, 2, 3]},
    })
})

test('отклоняет ответ генерации другого агрегата или с фактом записи в прибор', async () => {
    const base = parseRoutes([wireRoute], 12)[0]!
    let invalid = {deviceWritePerformed: true}
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.getList) return parse([unitWithNumbers(12, [1])])
        return parse({...serverPreviewResponse({...wireRoute, uid: 13}), ...invalid})
    })
    await expect(standardPreviewRepository.generate(base)).rejects.toThrow('ответ генератора')
    invalid = {deviceWritePerformed: false}
    await expect(standardPreviewRepository.generate(base)).rejects.toThrow('ответ генератора')
})

test('читает опоры выбранного агрегата через unit.getList без записи', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse([unitWithNumbers(12, [7, 2])]))
    expect(await standardPreviewRepository.getFulcrums(12)).toEqual([2, 7])
    expect(request).toHaveBeenCalledExactlyOnceWith(
        {
            iface: apiIfaces.unit,
            method: apiMethods.getList,
            where: 'id = 12',
        },
        expect.any(Function),
    )
})

test('не отправляет запрос с некорректным uid и не подменяет отсутствие опор', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse([unitWithNumbers(12, [])]))
    expect(() => standardPreviewRepository.getFulcrums(Number.NaN)).toThrow('идентификатор')
    expect(request).not.toHaveBeenCalled()
    await expect(standardPreviewRepository.getFulcrums(12)).rejects.toThrow('опор')
})

test('передаёт генератору сохранённые номера из маркера агрегата', async () => {
    const base = parseRoutes([{...wireRoute, uid: 1356}], 1356)[0]!
    const unit = {
        ...unitWithoutNumbers,
        shafts: [
            {id: 'fsp03d_shaft_1', block: 'fsp03d_block_1'},
            {
                id: '__fp__',
                _fulcrum_placements: {fsp03d_f1: {number: '15'}, fsp03d_f2: {number: '16'}},
            },
        ],
    }
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (row, parse) => {
        if (row.method === apiMethods.getList) return parse([unit])
        return parse(
            serverPreviewResponse(
                (row.data as {measureRoute: Record<string, never>}).measureRoute,
                [15, 16],
            ),
        )
    })
    await standardPreviewRepository.generate(base)
    expect(request.mock.calls[1]![0].data).toMatchObject({mutation: {fulcrumNumbers: [15, 16]}})
})

test.each(['SPECIAL', 'RMS'] as const)('передаёт вид %s в генератор СТД-500', async (kind) => {
    const base = parseRoutes([{...wireRoute, routeTypeId: 25}], 12)[0]!
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        if (request.method === apiMethods.getList) return parse([unitWithNumbers(12, [1])])
        const data = request.data as {measureRoute: Record<string, never>}
        return parse(serverPreviewResponse(data.measureRoute, [1]))
    })
    await standardPreviewRepository.generate(base, kind)
    expect(request.mock.calls[1]![0].data).toMatchObject({
        measureRoute: {routeTypeId: 25},
        mutation: {action: 'replace-standard-route', routeKind: kind},
    })
})
