import {act, renderHook} from '@testing-library/react'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {apiIfaces, apiMethods, diezApi, queryClient} from '@/shared/api'

import {parseEtalonUpdateOperation} from '../api/etalon-update'
import {readEtalonUpdateOutcome, type EtalonUpdatePlan} from '../api/etalon-update-plan'
import {readGroupPlacements, readGroupTargets} from '../api/group-etalon-update'
import {useAggregateEtalonUpdate} from '../hooks/useAggregateEtalonUpdate'
import {r13EtalonSchema, type EtalonUpdateInput} from '../model/etalon-update'
import {
    checkEtalonMaterial,
    checkEtalonReadback,
    getEtalonDifference,
} from '../utils/etalon-update-plan'

const config = {
    blocks: [{id: 'b'}],
    shafts: [{id: 's', block: 'b'}],
    fulcrums: [{id: 'f', shaft: 's'}],
    transmissions: [],
    bearings: [],
    supplements: [],
}
const first = 'A'.repeat(64)
const last = 'B'.repeat(64)
const stale = 'D'.repeat(64)
const input: EtalonUpdateInput = {
    etalonId: 8,
    expectedRevision: 7,
    mask: 5,
    direction: 'unit-to-etalon',
    sourceUnitId: 13,
    scope: 'one',
}
const common = {
    operation: 'readback',
    kind: 'etalon',
    id: 8,
    identity: null,
    revision: 9,
    readOnly: true,
    configurationSha256: last,
} as const
const configuration = {
    ...common,
    contractVersion: 'dies-etalon-r15f-source-exact-cfg-ds.v1',
    configuration: config,
    dsCount: 0,
    dsSha256: first,
    topMetaSha256: first,
    diagnosticStatesInitialized: true,
} as const
const pictures = {
    ...common,
    contractVersion: 'dies-etalon-r15fg-ds-picture.v1',
    picturesInitialized: true,
    schemeCount: 2,
    iconCount: 2,
    pictureSha256: first,
} as const
const member = {unitId: 13, matchedBlocks: 1, cancelled: false, changed: true}
const cfg = {
    ...member,
    changedCfg: true,
    changedDs: false,
    afterConfigSha256: first,
    afterDsSha256: first,
    afterTopMetaSha256: first,
    afterMasterShaftNo: 1,
    afterDiagnosticStates: {contractVersion: 1, items: []},
    nestedFourSetClonedBlocks: ['b'],
}
const picture = {
    ...member,
    changedBounds: true,
    changedPicture: true,
    afterPictureSha256: first,
    afterConfigSha256: last,
}
const stage = {
    unitId: 13,
    changedCount: 0,
    wouldChangeCount: 1,
    previewSha256: first,
    omittedReferences: [],
}
const response = {
    contractVersion: 'dies-etalon-r15i-atomic-masked-update.v1',
    operation: 'preview',
    etalonId: 8,
    revision: 7,
    finalRevision: 7,
    scope: 'one',
    direction: input.direction,
    preservesEtalonTemplateName: true,
    mask: 5,
    stages: ['CfgDs', 'Picture'],
    memberCount: 1,
    selectedUnitIds: [13],
    changedUnitIds: [],
    changedCount: 0,
    performed: [],
    previewSha256: first,
    databaseWritePerformed: false,
    readOnly: true,
    atomicTransaction: false,
    independentReadbackRequired: true,
    preliminary: [
        {...stage, stage: 'CfgDs', memberReports: [cfg]},
        {...stage, stage: 'Picture', memberReports: [picture]},
    ],
}
const etalon = {
    contractVersion: 1,
    etalonId: 8,
    revision: 9,
    name: 'Карточка',
    archived: false,
    databaseWritePerformed: false,
    snapshot: {
        version: 1,
        configuration: config,
        properties: {templateName: 'Тип', masterShaftNo: 1},
    },
}
const plan: EtalonUpdatePlan = {
    input,
    preview: parseEtalonUpdateOperation(response, input),
    before: {...configuration, revision: 7, configurationSha256: first},
    answers: [],
    etalonName: etalon.name,
    masterShaftNo: undefined,
    templateName: 'Тип',
}

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})

test('принимает обычную карточку R13 без архивных полей ДС и рисунков и берёт отдельное имя связи', () => {
    expect(checkEtalonMaterial(r13EtalonSchema.parse(etalon), 7)).toBe('Тип')
})

test('проверяет подшипники с современным полем опоры и старым именем поля', () => {
    const source = {
        ...config,
        bearings: [
            {id: 'one', fulcrum: 'f'},
            {id: 'two', fulcrumId: 'f'},
        ],
    }
    expect(
        getEtalonDifference(
            'R15F_BEARING_DECISION_REQUIRED:f',
            source,
            config,
            4,
            'etalon-to-unit',
        ),
    ).toMatchObject({key: 'bearings:f', counts: ['Подшипники опоры — в эталоне 2, в агрегате 0']})
})

test('сверяет итоговую конфигурацию после одновременного изменения блока и привязок рисунков', () => {
    expect(checkEtalonReadback(plan.preview, configuration, pictures).matches).toBe(true)
    expect(
        checkEtalonReadback(
            plan.preview,
            {...configuration, configurationSha256: stale},
            {...pictures, configurationSha256: stale},
        ).matches,
    ).toBe(false)
})

test.each([
    ['Тип', 1, true],
    ['Другой', 1, false],
    ['Тип', 2, false],
] as const)(
    'проверяет повторно прочитанное имя %s и номер задающего вала %i',
    async (templateName, masterShaftNo, matches) => {
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
            if (method === apiMethods.getEtalon)
                return parse({
                    ...etalon,
                    snapshot: {...etalon.snapshot, properties: {templateName, masterShaftNo}},
                })
            if (method === apiMethods.readEtalonCfgDsR15F) return parse(configuration)
            if (method === apiMethods.readEtalonDsPictureR15FG) return parse(pictures)
            throw Error('Запись при повторном чтении')
        })
        expect((await readEtalonUpdateOutcome(plan)).check.matches).toBe(matches)
        expect(request).toHaveBeenCalledTimes(3)
    },
)

test('не принимает неподтверждённое имя или отсутствующий вал в обратном плане', () => {
    expect(() =>
        parseEtalonUpdateOperation({...response, preservesEtalonTemplateName: false}, input),
    ).toThrow(/имени/)
    const preliminary = [
        {...stage, stage: 'CfgDs', memberReports: [{...cfg, afterMasterShaftNo: undefined}]},
        response.preliminary[1],
    ]
    expect(() => parseEtalonUpdateOperation({...response, preliminary}, input)).toThrow(/вал/)
})

test('читает уровни размещения и отвергает получателей из другого помещения', async () => {
    const room = {id: 7, name: 'Цех'}
    const enterprise = {id: 1, name: 'Завод'}
    const request = {
        etalonId: 8,
        expectedRevision: 7,
        scope: 'room' as const,
        scopePlacementId: room.id,
        placementLevelBinding: {enterpriseLevelId: 3, roomLevelId: 4},
    }
    vi.spyOn(diezApi, 'request').mockImplementation(async ({iface, method}, parse) => {
        expect(iface).toBe(apiIfaces.unit)
        if (method === apiMethods.readIntegratedEtalonPlacementsR15I)
            return parse({
                levels: [
                    {id: 3, name: 'Предприятие'},
                    {id: 4, name: 'Помещение'},
                ],
                placements: [
                    {...enterprise, level: 3, parent_id: null},
                    {...room, level: 4, parent_id: 1},
                ],
            })
        if (method === apiMethods.readIntegratedEtalonTargetsR15I)
            return parse({
                ...request,
                revision: 7,
                contractVersion: response.contractVersion,
                operation: 'select',
                readOnly: true,
                databaseWritePerformed: false,
                templateName: 'Тип',
                selectionSha256: first,
                members: [
                    {unitId: 13, unitid: 'P', name: 'Машина', room: {...room, id: 9}, enterprise},
                ],
            })
        throw Error('Неожиданный метод')
    })
    expect((await readGroupPlacements()).levels).toHaveLength(2)
    await expect(readGroupTargets(request)).rejects.toThrow(/области/)
})

test.each(['запись', 'потеря ответа', 'смена ревизии'])(
    'обратный обмен с перечитыванием, %s',
    async (mode) => {
        let revision = 7
        let writes = 0
        const reads: string[] = []
        vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
            if (writes) reads.push(args.method)
            switch (args.method) {
                case apiMethods.listEtalons:
                    return parse({
                        contractVersion: 1,
                        databaseWritePerformed: false,
                        items: [etalon],
                    })
                case apiMethods.getEtalon:
                    return parse({...etalon, revision})
                case apiMethods.readEtalonCfgDsR15F: {
                    const working = (args.data as {kind: string}).kind === 'unit'
                    return parse(
                        working
                            ? {
                                  ...configuration,
                                  id: 13,
                                  kind: 'unit',
                                  identity: {id: 13, name: 'Насос', unitid: 'P13'},
                                  revision: null,
                              }
                            : {
                                  ...configuration,
                                  revision,
                                  configurationSha256: revision === 7 ? first : last,
                              },
                    )
                }
                case apiMethods.readEtalonDsPictureR15FG:
                    return parse({
                        ...pictures,
                        revision,
                        configurationSha256: revision === 7 ? first : last,
                    })
                case apiMethods.previewIntegratedEtalonUpdateR15I:
                    return parse(response)
                case apiMethods.applyIntegratedEtalonUpdateR15I:
                    writes++
                    revision = mode === 'смена ревизии' ? 10 : 9
                    if (mode === 'потеря ответа') throw Error('timeout')
                    return parse({
                        ...response,
                        operation: 'apply',
                        readOnly: false,
                        atomicTransaction: true,
                        finalRevision: 9,
                        changedUnitIds: [13],
                        changedCount: 2,
                        databaseWritePerformed: true,
                        performed: response.preliminary.map((stage, index) => ({
                            ...stage,
                            changedCount: 1,
                            beforeRevision: 7 + index,
                            afterRevision: 8 + index,
                        })),
                    })
                default:
                    throw Error(args.method)
            }
        })
        const {result} = renderHook(() => useAggregateEtalonUpdate(13, true, async () => {}), {
            wrapper: AppProviders,
        })
        await act(async () =>
            result.current.preview({etalonId: 8, mask: 5, direction: 'unit-to-etalon'}),
        )
        expect(result.current.plan?.preview.previewSha256).toBe(first)
        expect(writes).toBe(0)
        await act(async () => {
            await Promise.all([result.current.apply(), result.current.apply()])
        })
        expect(result.current.outcome?.message).toContain(
            mode === 'потеря ответа'
                ? 'Исход неизвестен'
                : mode === 'смена ревизии'
                  ? 'изменился снова'
                  : 'Данные совпадают',
        )
        if (mode === 'потеря ответа') await act(async () => result.current.readAgain())
        expect(writes).toBe(1)
        expect(reads.filter((method) => method === apiMethods.getEtalon)).toHaveLength(
            mode === 'потеря ответа' ? 2 : 1,
        )
        expect(reads).toEqual(
            expect.arrayContaining([
                apiMethods.readEtalonCfgDsR15F,
                apiMethods.readEtalonDsPictureR15FG,
            ]),
        )
    },
)
