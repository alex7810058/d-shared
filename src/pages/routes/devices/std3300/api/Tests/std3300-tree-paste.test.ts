import {createHash} from 'node:crypto'

import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {parseRoutes} from '../../../../api/parsers'
import {
    copyStd3300Scope,
    planStd3300Paste,
    Std3300PasteCollisionError,
    Std3300PasteUncertainError,
    std3300TreePasteRepository,
} from '../std3300-tree-paste'

const body = {
    fulcrumNo: 1,
    direction: 'Vert',
    inputKind: 'Signal',
    mode: 'Ordinary',
    deviceType: 'STD3300',
    units: 'Accel',
    size: 16384,
    upperFreq: 1000,
    filterFreq: 2,
    avgCount: 0,
    signalValueType: 'Rms',
    input: 'PlugAndPlay',
    synchronization: 'Free',
}
const wire = {
    id: 8,
    uid: 12,
    name: '',
    routeTypeId: 17,
    routeContractVersion: 5,
    targetDeviceTypeCode: 18,
    deviceSnapshot: null,
    deviceExtension: {
        kind: 'STD3300',
        contractVersion: 1,
        config: {usedChannels: 1, channelSensitivity1: null, channelSensitivity2: null},
    },
    items: [
        {id: 91, enabled: true, sortOrder: 0, tagAddr: '91', measurementConfig: {special: body}},
    ],
}
function base() {
    return parseRoutes([structuredClone(wire)], 12)[0]!
}
afterEach(() => vi.restoreAllMocks())

test('снимок направления независим от последующей правки источника и сохраняет контрольную сумму', () => {
    const route = base()
    const clipboard = copyStd3300Scope(route, {kind: 'direction', fulcrumNo: 1, direction: 'Vert'})
    route.items[0]!.raw.measurementConfig = {special: {...body, upperFreq: 4000}}
    const plan = planStd3300Paste(base(), clipboard, {
        kind: 'direction',
        fulcrumNo: 2,
        direction: 'Axial',
    })
    expect(plan.items[1]!.measurementConfig).toEqual({
        special: {...body, fulcrumNo: 2, direction: 'Axial'},
    })
    function stable(value: unknown): string {
        if (Array.isArray(value)) return '[' + value.map(stable).join(',') + ']'
        if (value !== null && typeof value === 'object')
            return (
                '{' +
                Object.entries(value)
                    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
                    .map(([key, child]) => JSON.stringify(key) + ':' + stable(child))
                    .join(',') +
                '}'
            )
        return JSON.stringify(value)
    }
    expect(plan.operation.expectedClipboardSemanticSha256).toBe(
        createHash('sha256')
            .update('1|' + stable({special: body}))
            .digest('hex')
            .toUpperCase(),
    )
    expect(plan.operation.expectedExistingSemanticSha256).toBe(
        createHash('sha256')
            .update('91|1|0|' + stable({special: body}))
            .digest('hex')
            .toUpperCase(),
    )
})

test('не заменяет занятую группу без выбора и заменяет только её после подтверждения', () => {
    const route = base()
    const clipboard = copyStd3300Scope(route, {kind: 'fulcrum', fulcrumNo: 1})
    expect(() => planStd3300Paste(route, clipboard, {kind: 'fulcrum', fulcrumNo: 1})).toThrow(
        Std3300PasteCollisionError,
    )
    const plan = planStd3300Paste(route, clipboard, {kind: 'fulcrum', fulcrumNo: 1}, 'replace')
    expect(plan.removedItemIds).toEqual([91])
    expect(plan.items).toHaveLength(1)
    expect(plan.items[0]!.id).toBe(-1)
})

test('после потери ответа сверяет вставку чтением и не отправляет повторную запись', async () => {
    const route = base()
    const plan = planStd3300Paste(route, copyStd3300Scope(route, {kind: 'fulcrum', fulcrumNo: 1}), {
        kind: 'fulcrum',
        fulcrumNo: 2,
    })
    const saved = {
        ...wire,
        items: plan.items.map((item) => ({
            ...item,
            id: item.id < 0 ? 101 : item.id,
            tagAddr: 'server',
        })),
    }
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_r, parse) => parse([wire]))
    request.mockRejectedValueOnce(new Error('TIMEOUT'))
    request.mockImplementationOnce(async (_r, parse) =>
        parse([{...saved, items: saved.items.slice(0, 1)}]),
    )
    await expect(std3300TreePasteRepository.apply(plan)).rejects.toBeInstanceOf(
        Std3300PasteUncertainError,
    )
    request.mockImplementationOnce(async (_r, parse) => parse([saved]))
    await expect(std3300TreePasteRepository.reconcile(plan)).resolves.toMatchObject({
        id: 8,
        items: [{id: 91}, {id: 101}],
    })
    expect(
        request.mock.calls.filter(([call]) => call.method === apiMethods.putMeasureRoute),
    ).toHaveLength(1)
})

test('не принимает прежний ID удалённой функции за новую вставленную функцию', async () => {
    const route = base()
    const plan = planStd3300Paste(
        route,
        copyStd3300Scope(route, {kind: 'fulcrum', fulcrumNo: 1}),
        {kind: 'fulcrum', fulcrumNo: 1},
        'replace',
    )
    vi.spyOn(diezApi, 'request').mockImplementationOnce(async (_request, parse) => parse([wire]))
    await expect(std3300TreePasteRepository.reconcile(plan)).rejects.toBeInstanceOf(
        Std3300PasteUncertainError,
    )
})
