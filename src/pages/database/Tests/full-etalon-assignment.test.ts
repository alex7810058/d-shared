import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import {etalonUpdateApi} from '../api/etalon-update'
import {getEtalonBlockCounts, getEtalonBlockStageOptions} from '../api/etalon-update-blocks'
import {fullEtalonAssignmentApi} from '../api/full-etalon-assignment'
import {fullEtalonAssignmentError} from '../utils/full-etalon-assignment'
import {
    envelope,
    material,
    selection,
    cloneIdsByUnit,
    workingRouteSlots,
    preview,
    receipt,
    read,
    archive,
} from './fixtures/full-etalon-assignment'

function setup(
    readData: unknown = read,
    archiveAfter: unknown = archive,
    previewData: unknown = preview,
    receiptData: unknown = receipt,
) {
    let historyReads = 0
    return vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
        const result =
            method === apiMethods.previewIntegratedIdokP2F
                ? previewData
                : method === apiMethods.applyModernFullIdokP2I
                  ? receiptData
                  : method === apiMethods.readModernFullIdokP2I
                    ? readData
                    : method === apiMethods.getDiagnosisHistory
                      ? historyReads++ === 0
                          ? archive
                          : archiveAfter
                      : undefined
        if (result === undefined) throw Error('Неизвестный метод')
        return parse(result)
    })
}

afterEach(() => vi.restoreAllMocks())

test('применяет один раз ту же карту и хеш, которые вернул P2F', async () => {
    const transport = setup()
    const plan = await fullEtalonAssignmentApi.preview(selection)
    const accepted = await fullEtalonAssignmentApi.apply(plan)
    expect(transport.mock.calls.map(([req]) => [req.method, req.data]).slice(0, 3)).toEqual([
        [apiMethods.previewIntegratedIdokP2F, {...selection, scope: 'one', decision: 'IDOK'}],
        [apiMethods.getDiagnosisHistory, expect.objectContaining({uid: 13})],
        [
            apiMethods.applyModernFullIdokP2I,
            {
                ...selection,
                scope: 'one',
                confirm: 'apply-modern-full-idok',
                cloneIdsByUnit,
                expectedP2FEnvelopeSha256: envelope,
            },
        ],
    ])
    expect(await fullEtalonAssignmentApi.verify(plan, accepted)).toBe(true)
})

test('после потери ответа проверяет сохранённый результат и прежний архив', async () => {
    const transport = setup()
    const plan = await fullEtalonAssignmentApi.preview(selection)
    expect(await fullEtalonAssignmentApi.verify(plan)).toBe(true)
    expect(transport.mock.calls.map(([req]) => req.method)).not.toContain(
        apiMethods.applyModernFullIdokP2I,
    )
})

test('сверяет замену рабочих неисправностей с планом и отдельным чтением', async () => {
    const possibleDefectChanges = {
        previousCount: 2,
        nextCount: 1,
        previousSha256: 'A'.repeat(64),
        nextSha256: 'B'.repeat(64),
    }
    setup(
        {...read, possibleDefectChanges: {...possibleDefectChanges, nextSha256: 'C'.repeat(64)}},
        archive,
        {...preview, members: [{...preview.members[0], possibleDefectChanges}]},
        {...receipt, members: [{...receipt.members[0], possibleDefectChanges}]},
    )
    const plan = await fullEtalonAssignmentApi.preview(selection)
    expect(plan.member).toMatchObject({possibleDefectChanges})
    const accepted = await fullEtalonAssignmentApi.apply(plan)
    expect(await fullEtalonAssignmentApi.verify(plan, accepted)).toBe(false)
})

test('подтверждает набор схем каждого блока только при совпадении контрольного чтения', async () => {
    const blockSchemeChanges = {
        previousCount: 2,
        nextCount: 4,
        previousSha256: 'A'.repeat(64),
        nextSha256: 'D'.repeat(64),
    }
    setup(
        {...read, blockSchemeChanges: {...blockSchemeChanges, nextCount: 2}},
        archive,
        {...preview, members: [{...preview.members[0], blockSchemeChanges}]},
        {...receipt, members: [{...receipt.members[0], blockSchemeChanges}]},
    )
    const plan = await fullEtalonAssignmentApi.preview(selection)
    expect(plan.member).toMatchObject({blockSchemeChanges})
    const accepted = await fullEtalonAssignmentApi.apply(plan)
    expect(await fullEtalonAssignmentApi.verify(plan, accepted)).toBe(false)
})

test('отвергает чтение с маршрутом, которому присвоили ID источника', async () => {
    setup({
        ...read,
        workingRouteSlots: [
            {...workingRouteSlots[0], workingRouteId: 321},
            ...workingRouteSlots.slice(1),
        ],
    })
    const plan = await fullEtalonAssignmentApi.preview(selection)
    expect(await fullEtalonAssignmentApi.verify(plan)).toBe(false)
})

test('фиксирует потерю доступа хотя бы к одной прежней архивной записи', async () => {
    setup(read, [])
    const plan = await fullEtalonAssignmentApi.preview(selection)
    expect(await fullEtalonAssignmentApi.verify(plan)).toBe(false)
})

test.each([
    'IDOK_P2I_TRANSACTION_READBACK_MISMATCH:13',
    'IDOK_P2I_ROUTE_BINDING_MISMATCH',
    'IDOK_P2I_PRIOR_ROUTE_READBACK_INVALID',
    'IDOK_P2I_DEVICE_BINDING_READBACK_INVALID',
    'IDOK_P2I_ROUTE_READBACK_INVALID',
])('отличает подтверждённый откат %s от потери ответа', (code) => {
    expect(fullEtalonAssignmentError(new ApiResponseError(code))).toMatchObject({
        kind: 'declined',
        message: expect.stringContaining('отменил присваивание'),
    })
})

test('различает отказ по праву, устаревший план и потерю ответа', () => {
    expect(fullEtalonAssignmentError(new ApiResponseError('IDOK_P2I_APPLY_FORBIDDEN'))).toEqual({
        kind: 'declined',
        message: 'Нет права на полное присваивание эталона.',
    })
    expect(
        fullEtalonAssignmentError(new ApiResponseError('IDOK_P2I_FROZEN_P2F_CANDIDATE_CHANGED')),
    ).toMatchObject({kind: 'stale'})
    expect(fullEtalonAssignmentError(new TypeError('Failed to fetch'))).toMatchObject({
        kind: 'unknown',
    })
})

test('показывает причину недоступности и не отправляет запись для такого плана', async () => {
    const transport = setup(read, archive, {
        ...preview,
        unavailableReason: 'IDOK_P2I_SOURCE_DEFECTS_UNSUPPORTED',
    })
    const plan = await fullEtalonAssignmentApi.preview(selection)
    expect(plan.unavailableReason).toBe(
        'Не удалось сопоставить правила неисправностей эталона с новой конфигурацией.',
    )
    await expect(fullEtalonAssignmentApi.apply(plan)).rejects.toThrow(plan.unavailableReason!)
    expect(transport.mock.calls.map(([req]) => req.method)).not.toContain(
        apiMethods.applyModernFullIdokP2I,
    )
})

test('передаёт остановку в обе стадии по одному решению и исключает служебную запись из числа блоков', () => {
    const rest = {shafts: [], fulcrums: [], transmissions: [], bearings: [], supplements: []}
    expect(
        getEtalonBlockCounts(
            {...rest, blocks: [{id: 'a'}, {id: 'b'}]},
            {...rest, blocks: [{id: '__fp__'}, {id: 'c'}]},
        ),
    ).toEqual({etalonCount: 2, unitCount: 1})
    expect(getEtalonBlockStageOptions(7, 'IDCANCEL')).toEqual({
        cfgDs: {blockDecision: 'IDCANCEL', nestedDecisions: {}},
        picture: {blockDecision: 'IDCANCEL', nestedDecisions: {}},
    })
    expect(getEtalonBlockStageOptions(2, 'IDYES', {'blocks[0]': 'IDNO'})).toEqual({
        cfgDs: {blockDecision: 'IDYES', nestedDecisions: {}},
    })
})

test('принимает раннюю запись свойств после остановки блоков и отвергает их обновление', async () => {
    const input = {
        ...selection,
        direction: 'etalon-to-unit',
        scope: 'one',
        mask: 4,
        optionsByUnit: {'13': {cfgDs: {blockDecision: 'IDCANCEL', nestedDecisions: {}}}},
    } as const
    const member = {
        unitId: 13,
        matchedBlocks: 0,
        cancelled: true,
        changed: true,
        changedCfg: true,
        changedDs: false,
        afterConfigSha256: material,
        afterDsSha256: material,
        afterTopMetaSha256: material,
        afterDiagnosticStates: {contractVersion: 1, items: []},
        nestedFourSetClonedBlocks: [],
    }
    const response = {
        contractVersion: 'dies-etalon-r15i-atomic-masked-update.v1',
        operation: 'preview',
        direction: 'etalon-to-unit',
        scope: 'one',
        mask: 4,
        stages: ['CfgDs'],
        etalonId: 8,
        revision: 7,
        finalRevision: 7,
        memberCount: 1,
        selectedUnitIds: [13],
        preliminary: [
            {
                stage: 'CfgDs',
                unitId: 13,
                wouldChangeCount: 1,
                previewSha256: envelope,
                changedCount: 0,
                omittedReferences: [],
                memberReports: [member],
            },
        ],
        performed: [],
        changedUnitIds: [],
        changedCount: 0,
        previewSha256: envelope,
        databaseWritePerformed: false,
        readOnly: true,
        atomicTransaction: false,
        independentReadbackRequired: true,
    }
    vi.spyOn(diezApi, 'request').mockImplementation(async (_request, parse) => parse(response))
    await expect(etalonUpdateApi.preview(input)).resolves.toMatchObject({operation: 'preview'})
    member.changedDs = true
    await expect(etalonUpdateApi.preview(input)).rejects.toThrow('Ответ API не соответствует')
})

test('сверяет заменённый основной маршрут с подтверждением записи и повторным чтением', async () => {
    const old = {replacedMainRouteId: 42}
    const selected = {...preview, members: [{...preview.members[0], ...old}]}
    const accepted = {...receipt, members: [{...receipt.members[0], ...old}]}
    setup({...read, replacedMainRouteId: 43}, archive, selected, accepted)
    const plan = await fullEtalonAssignmentApi.preview(selection)
    const written = await fullEtalonAssignmentApi.apply(plan)
    expect(await fullEtalonAssignmentApi.verify(plan, written)).toBe(false)
    vi.restoreAllMocks()
    setup({...read, ...old}, archive, selected, {
        ...receipt,
        members: [{...receipt.members[0], replacedMainRouteId: null}],
    })
    await expect(fullEtalonAssignmentApi.apply(plan)).rejects.toThrow('Ответ о записи')
})

test.each([
    [42, 42],
    [43, 44],
])(
    'отклоняет повторы и отсутствие основного маршрута в списке для архива (%i, %i)',
    async (first, second) => {
        setup(read, archive, {
            ...preview,
            members: [
                {...preview.members[0], replacedMainRouteId: 42, archivedRouteIds: [first, second]},
            ],
        })
        await expect(fullEtalonAssignmentApi.preview(selection)).rejects.toThrow(
            /archivedRouteIds|Предпросмотр полного присваивания/,
        )
    },
)

test('сверяет весь состав архива при записи и чтении независимо от порядка маршрутов', async () => {
    const old = {replacedMainRouteId: 42, archivedRouteIds: [42, 43, 44]}
    const selected = {...preview, members: [{...preview.members[0], ...old}]}
    const accepted = {
        ...receipt,
        members: [{...receipt.members[0], ...old, archivedRouteIds: [44, 43, 42]}],
    }
    setup({...read, ...old}, archive, selected, accepted)
    const plan = await fullEtalonAssignmentApi.preview(selection)
    const written = await fullEtalonAssignmentApi.apply(plan)
    expect(await fullEtalonAssignmentApi.verify(plan, written)).toBe(true)
    vi.restoreAllMocks()
    setup({...read, ...old, archivedRouteIds: [42, 43, 45]}, archive, selected, {
        ...receipt,
        members: [{...receipt.members[0], replacedMainRouteId: 42}],
    })
    await expect(fullEtalonAssignmentApi.apply(plan)).rejects.toThrow('Ответ о записи')
    expect(await fullEtalonAssignmentApi.verify(plan)).toBe(false)
})

test('маршрут из архива нельзя подтвердить как новую копию', async () => {
    const old = {archivedRouteIds: [501]}
    setup(
        {...read, ...old},
        archive,
        {...preview, members: [{...preview.members[0], ...old}]},
        {...receipt, members: [{...receipt.members[0], ...old}]},
    )
    const plan = await fullEtalonAssignmentApi.preview(selection)
    await expect(fullEtalonAssignmentApi.apply(plan)).rejects.toThrow('Ответ о записи')
    expect(await fullEtalonAssignmentApi.verify(plan)).toBe(false)
})

test.each([
    ['AGGREGATE_COPY_ROUTE_AMBIGUOUS', /несколько маршрутов/],
    ['AGGREGATE_COPY_MULTIPLE_MAIN_ROUTES', /один основной/],
    ['AGGREGATE_COPY_ROUTE_TYPE_UNVERIFIED', /определить вид маршрута/],
] as const)('отличает отказ %s от потери ответа при присваивании', (code, message) => {
    expect(fullEtalonAssignmentError(new ApiResponseError(code))).toMatchObject({
        kind: 'declined',
        message: expect.stringMatching(message),
    })
})

test('показывает отказ в присваивании с несколькими основными маршрутами', () => {
    expect(
        fullEtalonAssignmentError(new ApiResponseError('IDOK_P2I_MULTIPLE_MAIN_ROUTES')),
    ).toMatchObject({
        kind: 'declined',
        message: expect.stringMatching(/основн/),
    })
})
