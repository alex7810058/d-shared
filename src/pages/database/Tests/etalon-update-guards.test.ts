import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {etalonUpdateApi} from '../api/etalon-update'
import {prepareEtalonUpdate} from '../api/etalon-update-plan'
import {
    etalonUpdateError,
    getEtalonDifference,
    isEtalonPreApplyRefusal,
} from '../utils/etalon-update-plan'

const config = {
    blocks: [{id: 'b'}],
    shafts: [{id: 's', block: 'b'}],
    fulcrums: [],
    transmissions: [],
    supplements: [],
    bearings: [],
}
const snapshot = {version: 1, configuration: config, properties: {templateName: 'Серия'}}
const card = {
    contractVersion: 1,
    etalonId: 8,
    revision: 7,
    name: 'Карточка',
    archived: false,
    databaseWritePerformed: false,
    snapshot,
}
afterEach(() => vi.restoreAllMocks())

test.each([{expectedRevision: 6}, {expectedTemplateName: 'Карточка'}])(
    'отказывается строить план при изменении выбранного эталона %j',
    async (expected) => {
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
            expect(method).toBe(apiMethods.getEtalon)
            return parse(card)
        })
        await expect(
            prepareEtalonUpdate(13, {
                ...expected,
                etalonId: 8,
                mask: 4,
                direction: 'etalon-to-unit',
            }),
        ).rejects.toThrow(/изменил/)
        expect(request).toHaveBeenCalledTimes(1)
    },
)

test('оба контрольных чтения запрашивают данные редактора R13', async () => {
    const request = vi.spyOn(diezApi, 'request').mockRejectedValue(Error('stop'))
    await Promise.allSettled([
        etalonUpdateApi.readConfiguration(13),
        etalonUpdateApi.readPictures(13),
    ])
    expect(request.mock.calls.map(([r]) => r.data)).toEqual([
        {kind: 'unit', id: 13, integrated: true},
        {kind: 'unit', id: 13, integrated: true},
    ])
})

test('показывает опору без вала и обе разновидности связи передачи с блоком', () => {
    const source = {
        ...config,
        fulcrums: [{id: 'f', block: 'b', shaft: null}],
        transmissions: [
            {id: 't', blockId: 'b'},
            {id: 'u', block: 'b'},
        ],
    }
    expect(
        getEtalonDifference(
            'R15F_NESTED_DECISION_REQUIRED:blocks[0]',
            source,
            config,
            4,
            'etalon-to-unit',
        ),
    ).toMatchObject({
        counts: ['Опоры — в эталоне 1, в агрегате 0', 'Передачи — в эталоне 2, в агрегате 0'],
    })
})

test.each([
    'R15F_SUPPLEMENT_DECISION_REQUIRED:s',
    'R15FG_SUPPLEMENT_DECISION_REQUIRED:supplements:s',
])('считает оба вида ссылки довеска на вал при %s', (message) => {
    const source = {
        ...config,
        supplements: [
            {id: 'd', shaft: 's'},
            {id: 'd2', shaftId: 's'},
        ],
    }
    expect(getEtalonDifference(message, source, config, 5, 'etalon-to-unit')).toMatchObject({
        key: 'supplements:s',
        counts: ['Довески вала — в эталоне 2, в агрегате 0'],
    })
})

test.each(['TIMEOUT', 'R15I_UPDATE_NOTIFICATION_FAILED', 'R15F_UNKNOWN_ERROR'])(
    'не считает %s подтверждённым отказом',
    (message) => {
        expect(isEtalonPreApplyRefusal(message)).toBe(false)
    },
)

test.each([
    ['AGGREGATE_COPY_ROUTE_AMBIGUOUS', /несколько маршрутов/],
    ['AGGREGATE_COPY_MULTIPLE_MAIN_ROUTES', /один основной/],
    ['AGGREGATE_COPY_ROUTE_TYPE_UNVERIFIED', /определить вид маршрута/],
    ['R15F_CUNIT_BLOCK_DECISION_REQUIRED', /Число блоков/],
    ['R15FG_CUNIT_BLOCK_DECISION_REQUIRED', /Число блоков/],
    ['R15FG_NESTED_DECISION_REQUIRED:blocks[1]', /Состав изменился/],
    ['R15FG_SUPPLEMENT_DECISION_REQUIRED:supplements:s', /Состав изменился/],
    ['R15F_BEARING_DECISION_REQUIRED:f', /Состав изменился/],
    ['R15F_SUPPLEMENT_DECISION_REQUIRED:s', /Состав изменился/],
    ['R15F_UNUSED_NESTED_DECISION:blocks[0]', /Состав изменился/],
    ['R15F_EQUAL_NESTED_COUNT_CHANGED', /Состав изменился/],
    ['R15I_COMPONENT_FINGERPRINT_DRIFT', /отменил все изменения/],
    ['R15H_SOURCE_SLOT_NOT_CONFIGURED:1', /позиции маршрутов/],
    ['R15H_ROUTE_ARCHIVE_MISSING', /позиции маршрутов/],
    ['R15H_ROUTE_SLOT_ARCHIVE_SHA_UNPROVEN', /позиции маршрутов/],
    ['R15H_BOUND_ARCHIVED_ROUTE_NOT_FOUND:71', /позиции маршрутов/],
    ['R15I_ARCHIVED_PLACEMENT_IN_CHAIN', /размещение/],
    ['R15F_CROSS_BLOCK_REFERENCE_NOT_MAPPED:b/s', /связанных элементов/],
    ['R15H_WORKING_SLOTS_READBACK_FAILED', /отменил обновление/],
    ['R15H_MULTIPLE_MAIN_ROUTES', /один основной/],
    ['R15H_DEVICE_BINDING_RECONCILIATION_REQUIRED:23', /связан с прибором/],
    ['R15H_SOURCE_FULCRUM_CONFLICT', /опор/],
    ['R15H_TARGET_FULCRUM_UNRESOLVED', /опор/],
    ['R15H_UNASSIGNED_ROUTE_COLLISION', /сохранён/],
] as const)('показывает подтверждённую причину отказа %s', (message, text) => {
    expect(isEtalonPreApplyRefusal(message)).toBe(true)
    expect(etalonUpdateError(Error(message), 'etalon-to-unit')).toMatch(text)
})
