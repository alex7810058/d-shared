import {createHash} from 'node:crypto'

import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import {parseRoutes} from '../../../../api/parsers'
import {planStd3300Correction} from '../../model/std3300-device-correction'
import {
    std3300DeviceCorrection,
    Std3300CorrectionUncertainError,
} from '../std3300-device-correction'

export const rawCorrectionRoute = {
    id: 8,
    uid: 12,
    routeContractVersion: 5,
    name: 'Обход',
    routeTypeId: 17,
    targetDeviceTypeCode: 18,
    deviceSnapshot: null,
    deviceExtension: {
        kind: 'STD3300',
        contractVersion: 1,
        config: {usedChannels: 1, channelSensitivity1: null, channelSensitivity2: null},
    },
    items: [500, 1000].map((upperFreq, index) => ({
        id: 91 + index,
        enabled: true,
        sortOrder: index,
        tagAddr: String(91 + index),
        measurementConfig: {
            special: {
                fulcrumNo: 1,
                direction: 'Vert',
                inputKind: 'Signal',
                mode: 'Ordinary',
                units: 'Accel',
                deviceType: 'STD510',
                upperFreq,
                filterFreq: 0,
                size: 8192,
                avgCount: 2,
                legacyDirectionField: 1,
                legacyScaleField: 39,
                legacyInputField: 8,
                legacyGainField: 18,
                legacySynchField: 161,
                comment: 'Сохранить',
                warnLimit: 20,
                alarmLimit: 40,
            },
        },
    })),
}
const route = () => parseRoutes([structuredClone(rawCorrectionRoute)], 12)[0]!
afterEach(() => vi.restoreAllMocks())

test('сохраняет ID выжившей функции и исходные поля при коррекции и очистке', () => {
    const base = route()
    const plan = planStd3300Correction(base)
    expect(plan.removedItemIds).toEqual([92])
    expect(plan.items).toEqual([
        {
            id: 91,
            enabled: true,
            sortOrder: 0,
            measurementConfig: {
                special: {
                    ...rawCorrectionRoute.items[0]!.measurementConfig.special,
                    deviceType: 'STD3300',
                    filterFreq: 5,
                    avgCount: 4,
                    legacyGainField: 17,
                    legacySynchField: 160,
                    scale: 'Linear',
                    input: 'PlugAndPlay',
                    signalValueType: 'Rms',
                    synchronization: 'Free',
                },
            },
        },
    ])
    expect(plan.contract).toMatchObject({
        routeState: 'ForeignDefined',
        confirmationRequired: true,
        deviceTypeConfirmed: false,
        expectedExistingItemCount: 2,
        expectedPlannedItemCount: 1,
    })
    const stable = (value: unknown): string =>
        value && typeof value === 'object'
            ? '{' +
              Object.keys(value)
                  .sort()
                  .map(
                      (key) =>
                          JSON.stringify(key) +
                          ':' +
                          stable((value as Record<string, unknown>)[key]),
                  )
                  .join(',') +
              '}'
            : JSON.stringify(value)
    const source = rawCorrectionRoute.items
        .map((item) => `${item.id}|1|${item.sortOrder}|${stable(item.measurementConfig)}`)
        .join('\n')
    expect(plan.contract.expectedExistingSemanticSha256).toBe(
        createHash('sha256').update(source).digest('hex').toUpperCase(),
    )
    expect(base.items[0]!.raw.measurementConfig).toEqual(
        rawCorrectionRoute.items[0]!.measurementConfig,
    )
})

test('для неопределённого прибора не требует подтверждения чужого типа и объясняет отсутствие raw полей', () => {
    const raw = structuredClone(rawCorrectionRoute)
    raw.items.forEach((item) => {
        item.measurementConfig.special.deviceType = 'Undefined'
    })
    expect(planStd3300Correction(parseRoutes([raw], 12)[0]!).contract).toMatchObject({
        routeState: 'Undefined',
        confirmationRequired: false,
    })
    const incomplete = route()
    const config = incomplete.items[0]!.raw.measurementConfig as {special: Record<string, unknown>}
    delete config.special.legacyGainField
    expect(() => planStd3300Correction(incomplete)).toThrow('legacyGainField')
})

test('после таймаута подтверждает результат чтением и не повторяет запись', async () => {
    const plan = planStd3300Correction(route())
    const request = vi.spyOn(diezApi, 'request')
    request.mockRejectedValueOnce(new Error('TIMEOUT'))
    request.mockImplementationOnce(async (_request, parse) =>
        parse([
            {
                ...rawCorrectionRoute,
                items: plan.items.map((item) => ({...item, tagAddr: String(item.id)})),
            },
        ]),
    )
    const saved = await std3300DeviceCorrection.apply(plan)
    expect(saved.items.map(({id}) => id)).toEqual([91])
    expect(request.mock.calls[0]![0]).toMatchObject({
        method: apiMethods.putMeasureRoute,
        data: {std3300SemanticRouteDeviceTypeCorrection: {deviceTypeConfirmed: true}},
    })
    expect(request).toHaveBeenCalledTimes(2)
})

test('отклоняет неожиданный результат чтения и объясняет отказ ссылочной целостности', async () => {
    const plan = planStd3300Correction(route())
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementationOnce(async (_request, parse) => parse({}))
    request.mockImplementationOnce(async (_request, parse) => parse([rawCorrectionRoute]))
    await expect(std3300DeviceCorrection.apply(plan)).rejects.toBeInstanceOf(
        Std3300CorrectionUncertainError,
    )
    request.mockRejectedValueOnce(
        new ApiResponseError(
            'STD3300 cleanByFreq cannot remove route items referenced by diagnosis_route_item',
        ),
    )
    await expect(std3300DeviceCorrection.apply(plan)).rejects.toThrow('расчётным маршрутом')
    expect(request).toHaveBeenCalledTimes(3)
})
