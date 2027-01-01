import {act, cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {
    placementFixture,
    unitFixture,
} from '@/features/equipment-tree/api/Tests/__fixtures__/equipment'
import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    queryClient,
    queryKeys,
} from '@/shared/api'

import {etalonUpdateApi} from '../api/etalon-update'
import type {EtalonUpdateInput} from '../model/etalon-update'
import {AggregateEtalonUpdateDialog} from '../ui/actions/AggregateEtalonUpdateDialog'
import {AggregatePropertiesDialog} from '../ui/actions/AggregatePropertiesDialog'
import {
    archive as fullArchive,
    preview as fullPreview,
    read as fullRead,
    receipt as fullReceipt,
} from './fixtures/full-etalon-assignment'
import {standardFixture, summary} from './fixtures/standard-transport'

const config = {
    blocks: [{id: 'b', name: 'Насос'}],
    shafts: [{id: 's', block: 'b'}],
    fulcrums: [],
    transmissions: [],
    bearings: [],
    supplements: [],
}
const etalon = {etalonId: 8, name: 'Эталон насоса', revision: 7, archived: false}
const snapshot = {
    version: 1,
    configuration: config,
    properties: {masterShaftNo: 1},
    diesLegacyTemplateIdentityV1: {templateName: 'Насос типовой'},
    diesEditableDiagnosticStatesV1: {contractVersion: 1, items: []},
    diesIdokBlockSchemesP2CV1: {contractVersion: 1, schemes: []},
    diesIdokIconBitsP2EV1: {contractVersion: 1, icons: []},
}
const props = {
    contractVersion: 3,
    id: 13,
    name: 'Насос 13',
    unitid: 'P13',
    isVertical: false,
    propertiesPersisted: true,
    rawMaxInspectIntervalDays: 0,
    properties: {
        templateName: 'Прежнее имя',
        masterShaftNo: null,
        maxInspectIntervalDays: 100,
        monitoring: false,
        reportId: -1,
        sourceTemplateUnitId: null,
    },
    availableMasterShafts: [],
    warnings: [],
}
const before = 'B'.repeat(64)
const after = 'A'.repeat(64)
const hash = 'E'.repeat(64)
const competingHash = 'C'.repeat(64)
const routeHash = 'D'.repeat(64)
const routeHeader = {targetDeviceTypeCode: 16, std3300EditorConfig: null}
const routeFixture = {
    uid: 13,
    routeTypeId: 1071,
    deletedAt: null,
    hadDeviceSnapshot: false,
    header: routeHeader,
    routeContentSha256: routeHash,
    items: [],
    hasExternalDeviceBinding: false,
    externalDeviceBindingSha256: before,
}
const workingRoutes = [
    {...routeFixture, id: 71, name: 'Рабочий специальный'},
    {
        ...routeFixture,
        id: 31,
        name: 'Рабочий СКЗ',
        hasExternalDeviceBinding: true,
        externalDeviceBindingSha256: after,
    },
]
const emptyRouteModes = {
    routeId: null,
    routeTypeId: null,
    name: '',
    itemCount: 0,
    header: null,
}
const etalonRoutes = [
    {...emptyRouteModes, slot: 2},
    {...emptyRouteModes, slot: 0, routeId: 401, routeTypeId: 1071, name: 'Основной эталона'},
    {...emptyRouteModes, slot: 1},
]
const routers: ReturnType<typeof createMemoryRouter>[] = []
const structuralSnapshot = {
    ...snapshot,
    configuration: {...config, shafts: [...config.shafts, {id: 's2', block: 'b'}]},
}
const chooseBlockSet = (data: EtalonUpdateInput) => {
    const choices = data.optionsByUnit?.['13']
    return choices?.cfgDs?.nestedDecisions['blocks[0]'] ||
        choices?.picture?.nestedDecisions['blocks[0]']
        ? undefined
        : 'R15F_NESTED_DECISION_REQUIRED:blocks[0]'
}

function setup({
    fixed,
    matched = false,
    knownSlots = false,
    source = snapshot,
    target = config,
    rejectPreview,
    applyBarrier,
    applyError,
    readbackError,
    changeAfterChoice = false,
    withEditor = false,
    failEditorOnce = false,
    delayCommit = false,
    loseFullReply = false,
    fullAssignmentUnavailable,
    supportsReverse = true,
    reverseMasterShaftNo = 2,
    skipRoutes = false,
}: {
    fixed?: {etalonId: number; revision: number}
    matched?: boolean
    knownSlots?: boolean
    source?: unknown
    target?: unknown
    rejectPreview?: (data: EtalonUpdateInput) => string | undefined
    applyBarrier?: Promise<void>
    applyError?: Error
    readbackError?: Error
    changeAfterChoice?: boolean
    withEditor?: boolean
    failEditorOnce?: boolean
    delayCommit?: boolean
    loseFullReply?: boolean
    fullAssignmentUnavailable?: string
    supportsReverse?: boolean
    reverseMasterShaftNo?: number | null
    skipRoutes?: boolean
} = {}) {
    let applied = false
    let archived = false
    let competingEdit = false
    let revision = 9
    let reverseApplied = false
    let routeApplied: 'unit' | 'etalon' | undefined
    let fullApplied = false
    const replacement = {
        replacedMainRouteId: 17,
        archivedRouteIds: [17, 18, 19],
        blockSchemeChanges: {
            previousCount: 2,
            nextCount: 1,
            previousSha256: before,
            nextSha256: after,
        },
    }
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        switch (args.method) {
            case apiMethods.getProperties:
                return parse(props)
            case apiMethods.getOne:
                return parse({id: 13, tcatalog: 'СТАРЫЙ'})
            case apiMethods.getList: {
                if (args.iface === apiIfaces.unitPlacement) return parse([placementFixture])
                if (args.iface !== apiIfaces.unit) return parse([])
                if (args.where && applied && failEditorOnce) {
                    failEditorOnce = false
                    throw Error('Не удалось перечитать агрегат')
                }
                const {id, unitid, name} = props
                return parse([
                    {
                        ...unitFixture,
                        placement_id: placementFixture.id,
                        id,
                        unitid,
                        name,
                        blocks: [
                            {
                                ...unitFixture.blocks[0],
                                id: 'b',
                                name: applied ? 'Обновлённый блок' : 'Исходный блок',
                            },
                        ],
                    },
                ])
            }
            case apiMethods.listEtalons:
                return parse({
                    contractVersion: 1,
                    databaseWritePerformed: false,
                    items: archived
                        ? []
                        : matched
                          ? [
                                {
                                    ...etalon,
                                    etalonId: 7,
                                    name: props.properties.templateName,
                                    templateName: 'Другой',
                                },
                                {...etalon, templateName: props.properties.templateName},
                            ]
                          : [etalon],
                })
            case apiMethods.getEtalon:
                return parse({
                    contractVersion: 1,
                    databaseWritePerformed: false,
                    ...etalon,
                    revision,
                    snapshot:
                        reverseApplied && source && typeof source === 'object'
                            ? {...source, properties: {masterShaftNo: reverseMasterShaftNo}}
                            : source,
                })
            case apiMethods.previewIntegratedIdokP2F:
                return parse({
                    ...fullPreview,
                    revision,
                    unavailableReason: fullAssignmentUnavailable ?? null,
                    members: [
                        {
                            ...fullPreview.members[0],
                            ...replacement,
                            unverifiedRouteHeaderSlots: [0],
                        },
                    ],
                })
            case apiMethods.applyModernFullIdokP2I:
                if (applyBarrier) await applyBarrier
                if (applyError) throw applyError
                fullApplied = true
                if (loseFullReply) throw Error('Ответ на запись потерян')
                return parse({
                    ...fullReceipt,
                    members: [{...fullReceipt.members[0], ...replacement}],
                    revision,
                })
            case apiMethods.readModernFullIdokP2I:
                if (!fullApplied) throw Error('Полное присваивание ещё не выполнено')
                return parse({...fullRead, ...replacement, sourceRevision: revision})
            case apiMethods.getDiagnosisHistory:
                return parse(fullArchive)
            case apiMethods.readEtalonRouteR15H: {
                const kind = (args.data as {kind: string}).kind
                const working = kind === 'unit'
                const modes =
                    routeApplied === 'etalon'
                        ? [
                              {...emptyRouteModes, slot: 0},
                              {...emptyRouteModes, slot: 1},
                              {
                                  ...emptyRouteModes,
                                  slot: 2,
                                  routeId: 31,
                                  routeTypeId: 1071,
                                  name: 'Рабочий СКЗ',
                              },
                          ]
                        : etalonRoutes
                return parse({
                    contractVersion: 'dies-etalon-r15h-three-route-copy.v1',
                    operation: 'readback',
                    kind,
                    id: working ? 13 : 8,
                    readOnly: true,
                    routeSha256: kind === routeApplied ? after : before,
                    databaseWritePerformed: false,
                    ...(working
                        ? {
                              workingRouteSlots:
                                  routeApplied === 'unit'
                                      ? [101, null, null].map((workingRouteId, slot) => ({
                                            slot,
                                            workingRouteId,
                                        }))
                                      : knownSlots
                                        ? [71, null, null].map((workingRouteId, slot) => ({
                                              slot,
                                              workingRouteId,
                                          }))
                                        : undefined,
                              routes:
                                  routeApplied === 'unit'
                                      ? [
                                            {...workingRoutes[0], deletedAt: '2026-11-19'},
                                            workingRoutes[1],
                                            {...routeFixture, id: 101, name: 'Основной эталона'},
                                        ]
                                      : workingRoutes,
                          }
                        : {
                              initialized: true,
                              revision,
                              modes,
                              sourceUnitId: routeApplied === 'etalon' ? 13 : 2,
                              unassignedRoutesCount: 1,
                              unassignedRoutesSha256: competingHash,
                          }),
                })
            }
            case apiMethods.readEtalonCfgDsR15F: {
                if (applied && readbackError) throw readbackError
                const isEtalon = (args.data as {kind: string}).kind === 'etalon'
                return parse({
                    contractVersion: 'dies-etalon-r15f-source-exact-cfg-ds.v1',
                    operation: 'readback',
                    kind: isEtalon ? 'etalon' : 'unit',
                    id: isEtalon ? 8 : 13,
                    revision: isEtalon ? revision : null,
                    identity: isEtalon ? null : {id: 13, unitid: 'P13', name: 'Насос 13'},
                    configuration: target,
                    configurationSha256:
                        applied || (isEtalon && reverseApplied)
                            ? after
                            : competingEdit
                              ? competingHash
                              : before,
                    topMetaSha256: applied || (isEtalon && reverseApplied) ? after : before,
                    diagnosticStatesInitialized: true,
                    dsSha256: applied || (isEtalon && reverseApplied) ? after : before,
                    dsCount: 0,
                    readOnly: true,
                })
            }
            case apiMethods.readEtalonDsPictureR15FG: {
                const isEtalon = (args.data as {kind: string}).kind === 'etalon'
                return parse({
                    contractVersion: 'dies-etalon-r15fg-ds-picture.v1',
                    operation: 'readback',
                    kind: isEtalon ? 'etalon' : 'unit',
                    id: isEtalon ? 8 : 13,
                    revision: isEtalon ? revision : null,
                    identity: isEtalon ? null : {uid: 13, unitid: 'P13', name: 'Насос 13'},
                    picturesInitialized: true,
                    pictureSha256: applied || (isEtalon && reverseApplied) ? after : before,
                    configurationSha256: applied || (isEtalon && reverseApplied) ? after : before,
                    schemeCount: 0,
                    iconCount: 2,
                    readOnly: true,
                })
            }
            case apiMethods.previewIntegratedEtalonUpdateR15I:
            case apiMethods.applyIntegratedEtalonUpdateR15I: {
                const data = args.data as EtalonUpdateInput
                const reverse = data.direction === 'unit-to-etalon'
                const apply = args.method === apiMethods.applyIntegratedEtalonUpdateR15I
                if (apply && applyBarrier) await applyBarrier
                const rejection = !apply && rejectPreview?.(data)
                if (rejection) throw new ApiResponseError(rejection)
                if (applyError instanceof ApiResponseError && apply) {
                    if (applyError.message === 'R15I_REVERSE_UPDATE_FORBIDDEN') throw applyError
                    revision++
                    archived = applyError.message === 'R15I_ETALON_NOT_FOUND'
                    throw applyError
                }
                if (data.mask === 8) {
                    const initialRevision = revision
                    const sourceIds = reverse ? [null, null, 31] : [401, null, null]
                    const sourceModes = sourceIds.map((sourceRouteId, slot) => ({
                        slot,
                        sourceRouteId,
                        sourceRouteTypeId: sourceRouteId ? 1071 : null,
                        sourceItemCount: 0,
                    }))
                    const actions = reverse
                        ? ['empty', 'empty', 'capture']
                        : ['replace-archive-prior', 'archive', 'no-op']
                    const modeOperations = sourceModes.map((mode, slot) => ({
                        ...mode,
                        action: actions[slot],
                        routeTypeId: reverse ? mode.sourceRouteTypeId : [1071, 1071, null][slot],
                        ...(reverse ? {} : {targetRouteId: slot === 1 ? 71 : null}),
                        ...(slot === 0 && !reverse ? {resultSha256: routeHash} : {}),
                    }))
                    const effect = skipRoutes ? 0 : reverse ? 1 : 2
                    if (apply) {
                        routeApplied = reverse ? 'etalon' : 'unit'
                        if (reverse) revision++
                        if (applyError) throw applyError
                    }
                    return parse({
                        contractVersion: 'dies-etalon-r15i-atomic-masked-update.v1',
                        operation: apply ? 'apply' : 'preview',
                        direction: data.direction,
                        preservesEtalonTemplateName: true,
                        scope: 'one',
                        mask: 8,
                        stages: ['Route'],
                        etalonId: 8,
                        revision: initialRevision,
                        finalRevision: revision,
                        memberCount: 1,
                        selectedUnitIds: [13],
                        preliminary: [
                            {
                                unitId: 13,
                                stage: 'Route',
                                previewSha256: hash,
                                wouldChangeCount: effect,
                                changedCount: 0,
                                sourceModes,
                                modeOperations: skipRoutes ? [] : modeOperations,
                                skipReason: skipRoutes
                                    ? 'CPP_DESTINATION_LEGACY_ID_EMPTY_OR_TEMPORARY'
                                    : null,
                                sourceRoutesSha256: after,
                                beforeWorkingRoutesSha256: before,
                                externalDeviceBindingsUntouched: true,
                            },
                        ],
                        performed: apply
                            ? [
                                  {
                                      unitId: 13,
                                      stage: 'Route',
                                      previewSha256: hash,
                                      changedCount: effect,
                                      beforeRevision: initialRevision,
                                      afterRevision: revision,
                                      createdRoutes: reverse
                                          ? []
                                          : [{slot: 0, priorRouteId: null, newRouteId: 101}],
                                  },
                              ]
                            : [],
                        changedUnitIds: apply ? [13] : [],
                        changedCount: apply ? effect : 0,
                        previewSha256: hash,
                        databaseWritePerformed: apply,
                        readOnly: !apply,
                        atomicTransaction: apply,
                        independentReadbackRequired: true,
                    })
                }
                if (changeAfterChoice && data.optionsByUnit) competingEdit = true
                const cloned =
                    data.optionsByUnit?.['13']?.cfgDs?.nestedDecisions['blocks[0]'] === 'IDYES'
                const stages = [
                    ...(data.mask & 6 ? ['CfgDs'] : []),
                    ...(data.mask & 1 ? ['Picture'] : []),
                ]
                const initialRevision = revision
                if (apply && !delayCommit) {
                    if (reverse) {
                        reverseApplied = true
                        revision += stages.length
                    } else applied = true
                }
                if (apply && applyError) throw applyError
                const reports = stages.map((stage) => ({
                    unitId: 13,
                    stage,
                    previewSha256: hash,
                    wouldChangeCount: 1,
                    changedCount: 0,
                    omittedReferences: [],
                    memberReports: [
                        {
                            unitId: 13,
                            matchedBlocks: 1,
                            cancelled: false,
                            changed: true,
                            changedCfg: Boolean(data.mask & 4),
                            changedDs: Boolean(data.mask & 2) || cloned,
                            changedMeta: false,
                            changedPicture: Boolean(data.mask & 1),
                            changedBounds: !reverse && Boolean(data.mask & 1),
                            afterDsSha256: after,
                            afterDiagnosticStates: {contractVersion: 1, items: []},
                            afterConfigSha256: after,
                            afterTopMetaSha256: after,
                            ...(reverse && stage === 'CfgDs' && data.mask & 4
                                ? {afterMasterShaftNo: reverseMasterShaftNo}
                                : {}),
                            afterPictureSha256: after,
                            nestedFourSetClonedBlocks: cloned ? ['b'] : [],
                        },
                    ],
                }))
                return parse({
                    contractVersion: 'dies-etalon-r15i-atomic-masked-update.v1',
                    operation: apply ? 'apply' : 'preview',
                    direction: data.direction,
                    ...(reverse && supportsReverse ? {preservesEtalonTemplateName: true} : {}),
                    scope: 'one',
                    mask: data.mask,
                    stages,
                    etalonId: 8,
                    revision: initialRevision,
                    finalRevision: revision,
                    memberCount: 1,
                    selectedUnitIds: [13],
                    preliminary: reports,
                    performed: apply
                        ? reports.map((stage, index) => ({
                              ...stage,
                              changedCount: 1,
                              beforeRevision: initialRevision + (reverse ? index : 0),
                              afterRevision: initialRevision + (reverse ? index + 1 : 0),
                          }))
                        : [],
                    changedCount: apply ? stages.length : 0,
                    changedUnitIds: apply ? [13] : [],
                    previewSha256: hash,
                    databaseWritePerformed: apply,
                    readOnly: !apply,
                    atomicTransaction: apply,
                    independentReadbackRequired: true,
                })
            }
            default:
                throw Error(`Неожиданный метод ${args.method}`)
        }
    })
    let element = <AggregatePropertiesDialog id={13} close={() => {}} />
    if (fixed)
        element = (
            <AggregateEtalonUpdateDialog
                id={13}
                name={props.name}
                unitid={props.unitid}
                fixed={fixed}
                canApply
                close={() => {}}
                refreshProperties={async () => {}}
            />
        )
    if (withEditor) {
        useSessionStore
            .getState()
            .setSession({user: {id: 1, login: 'test', name: 'Тест'}, token: 'test'})
        const router = createMemoryRouter(routes, {initialEntries: ['/database?node=unit:13']})
        routers.push(router)
        element = <RouterProvider router={router} />
    }
    const {unmount} = render(<AppProviders>{element}</AppProviders>)
    return {
        user: userEvent.setup(),
        request,
        unmount,
        commit: () => {
            applied = true
        },
    }
}

async function openUpdate(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', {name: 'Обновление данных'}))
    const dialog = within(screen.getByRole('dialog', {name: 'Обновить из эталона'}))
    await user.click(await dialog.findByRole('combobox', {name: 'Эталон'}))
    await user.click(await screen.findByRole('option', {name: 'Эталон насоса'}))
    const pictures = dialog.getByRole('checkbox', {name: 'Рисунки'})
    if (pictures.getAttribute('aria-checked') === 'true') await user.click(pictures)
    return dialog
}

test('в обмене маршрутами открывает три фиксированные позиции и блокирует план без назначений', async () => {
    const {user, request} = setup()
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Маршруты'}))
    expect(await dialog.findByRole('group', {name: 'Позиция 0 — Основной'})).toBeVisible()
    expect(dialog.getByRole('group', {name: 'Позиция 1 — Специальный'})).toBeVisible()
    expect(dialog.getByRole('group', {name: 'Позиция 2 — СКЗ'})).toBeVisible()
    expect(dialog.getByRole('button', {name: 'Предпросмотр'})).toBeDisabled()
    expect(
        request.mock.calls.some(
            ([args]) => args.method === apiMethods.applyIntegratedEtalonUpdateR15I,
        ),
    ).toBe(false)
})

async function selectRouteSlot(
    user: ReturnType<typeof userEvent.setup>,
    name: string,
    option: RegExp,
) {
    await user.click(await screen.findByRole('combobox', {name}))
    await user.click(await screen.findByRole('option', {name: option}))
}

test('переносит три позиции из эталона, отдельно подтверждает очистку и читает новый маршрут', async () => {
    const {user, request} = setup()
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Маршруты'}))
    await waitFor(() =>
        expect(dialog.getByRole('combobox', {name: 'Целевой маршрут, позиция 0'})).toBeEnabled(),
    )
    await selectRouteSlot(user, 'Целевой маршрут, позиция 0', /Создать новый маршрут/)
    await selectRouteSlot(user, 'Целевой маршрут, позиция 1', /Очистить Рабочий специальный №71/)
    await selectRouteSlot(user, 'Целевой маршрут, позиция 2', /^Пусто$/)
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(
        await dialog.findByText('Очистить позицию и архивировать рабочий маршрут.'),
    ).toBeVisible()
    expect(dialog.getByText(/В архиве нет сведений о настройках заголовка/)).toBeVisible()
    expect(
        request.mock.calls.filter(
            ([args]) => args.method === apiMethods.applyIntegratedEtalonUpdateR15I,
        ),
    ).toHaveLength(0)
    const stdRoutes = queryKeys.routesEditor.std500WorkingBaseRoutes(13)
    queryClient.setQueryData(stdRoutes, [])
    await user.click(dialog.getByRole('button', {name: 'Применить и очистить позиции'}))
    await waitFor(() => expect(queryClient.getQueryState(stdRoutes)?.isInvalidated).toBe(true))
    expect(await dialog.findByText('Позиция 0 — Основной · №101 Основной эталона')).toBeVisible()
    expect(dialog.getByText('Позиция 1 — Специальный · пусто')).toBeVisible()
    expect(
        dialog.getByText('Контрольное чтение выполнено. Данные совпадают с планом.'),
    ).toBeVisible()
    const writes = request.mock.calls.filter(
        ([args]) => args.method === apiMethods.applyIntegratedEtalonUpdateR15I,
    )
    expect(writes).toHaveLength(1)
    expect(writes[0]?.[0].data).toMatchObject({
        mask: 8,
        targetUnitId: 13,
        expectedPreviewSha256: hash,
        optionsByUnit: {
            '13': {
                route: {
                    slots: [
                        {
                            slot: 0,
                            targetRouteId: null,
                            routeTypeId: 1071,
                            confirmEmptySourceClear: false,
                        },
                        {
                            slot: 1,
                            targetRouteId: 71,
                            routeTypeId: 1071,
                            confirmEmptySourceClear: true,
                        },
                        {
                            slot: 2,
                            targetRouteId: null,
                            routeTypeId: null,
                            confirmEmptySourceClear: false,
                        },
                    ],
                },
            },
        },
    })
})

test('обратный обмен показывает прежнюю позицию, сохраняет три явных назначения и сверяет внешнюю привязку источника', async () => {
    const {user, request} = setup()
    const dialog = await openReverseUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Маршруты'}))
    await waitFor(() =>
        expect(dialog.getByRole('combobox', {name: 'Исходный маршрут, позиция 0'})).toBeEnabled(),
    )
    await selectRouteSlot(user, 'Исходный маршрут, позиция 0', /^Пусто$/)
    await selectRouteSlot(user, 'Исходный маршрут, позиция 1', /^Пусто$/)
    await selectRouteSlot(user, 'Исходный маршрут, позиция 2', /Рабочий СКЗ №31/)
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(await dialog.findByText('Очистить позицию эталона.')).toBeVisible()
    await user.click(dialog.getByRole('button', {name: 'Применить и очистить позиции'}))
    expect(await dialog.findByText('Позиция 2 — СКЗ · №31 Рабочий СКЗ')).toBeVisible()
    expect(
        dialog.getByText('Контрольное чтение выполнено. Данные совпадают с планом.'),
    ).toBeVisible()
    const writes = request.mock.calls.filter(
        ([args]) => args.method === apiMethods.applyIntegratedEtalonUpdateR15I,
    )
    expect(writes).toHaveLength(1)
    expect(writes[0]?.[0].data).toMatchObject({
        mask: 8,
        sourceUnitId: 13,
        expectedPreviewSha256: hash,
        optionsByUnit: {
            '13': {
                route: {
                    slots: [
                        {slot: 0, sourceRouteId: null},
                        {slot: 1, sourceRouteId: null},
                        {slot: 2, sourceRouteId: 31},
                    ],
                },
            },
        },
    })
})

test('временный код агрегата оставляет позиции видимыми в плане без записи маршрутов', async () => {
    const {user, request} = setup({skipRoutes: true})
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Маршруты'}))
    await waitFor(() =>
        expect(dialog.getByRole('combobox', {name: 'Целевой маршрут, позиция 0'})).toBeEnabled(),
    )
    await selectRouteSlot(user, 'Целевой маршрут, позиция 0', /Создать новый маршрут/)
    await selectRouteSlot(user, 'Целевой маршрут, позиция 1', /^Пусто$/)
    await selectRouteSlot(user, 'Целевой маршрут, позиция 2', /^Пусто$/)
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    const routePlan = within(await dialog.findByRole('list', {name: 'План переноса маршрутов'}))
    expect(routePlan.getByText(/пустой или временный код/)).toBeVisible()
    expect(routePlan.getByText('Позиция 1 — Специальный · пропущено')).toBeVisible()
    expect(dialog.queryByRole('button', {name: /Применить/})).not.toBeInTheDocument()
    expect(
        request.mock.calls.some(
            ([args]) => args.method === apiMethods.applyIntegratedEtalonUpdateR15I,
        ),
    ).toBe(false)
})

afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    queryClient.clear()
    localStorage.removeItem('diez.exchange.1')
    useSessionStore.getState().clearSession()
    routers.splice(0).forEach((router) => router.dispose())
})

test('повторяет чтение эталона без нового параметра только при отказе старого API от него', async () => {
    const unsupported = `ETALON_UNKNOWN_FIELD: ${apiMethods.getEtalon}.includeReportOptions`
    const request = vi
        .spyOn(diezApi, 'request')
        .mockRejectedValueOnce(new ApiResponseError(unsupported))
        .mockImplementationOnce(async (_, parse) =>
            parse({
                contractVersion: 1,
                databaseWritePerformed: false,
                ...etalon,
                snapshot,
            }),
        )
    await expect(etalonUpdateApi.getEtalon(8)).resolves.toMatchObject({etalonId: 8})
    expect(request.mock.calls.map(([args]) => args.data)).toEqual([
        {etalonId: 8, includeReportOptions: false},
        {etalonId: 8},
    ])
    const other = new ApiResponseError('ETALON_NOT_FOUND')
    request.mockRejectedValue(other)
    await expect(etalonUpdateApi.getEtalon(8)).rejects.toBe(other)
    expect(request).toHaveBeenCalledTimes(3)
})

async function openReverseUpdate(user: ReturnType<typeof userEvent.setup>) {
    const activeDialog = await openUpdate(user)
    await user.click(activeDialog.getByRole('radio', {name: 'Из агрегата в эталон'}))
    return within(screen.getByRole('dialog', {name: 'Обновить эталон из агрегата'}))
}

test('сохраняет выбранные категории в эталоне и перечитывает его итоговую ревизию', async () => {
    const {user, request} = setup()
    const dialog = await openReverseUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('checkbox', {name: 'Рисунки'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(await dialog.findByText(/Имя связи эталона сохранится/)).toBeInTheDocument()
    expect(dialog.getByText('Задающий вал эталона после обновления: 2.')).toBeInTheDocument()
    expect(dialog.getByText('Получатель: эталон «Эталон насоса»')).toBeInTheDocument()
    expect(
        request.mock.calls.some(([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I),
    ).toBe(false)

    await user.click(dialog.getByRole('button', {name: 'Применить обновление'}))
    expect(await dialog.findByText(/Данные совпадают с планом/)).toBeInTheDocument()
    expect(dialog.queryByText('Ревизия эталона')).not.toBeInTheDocument()
    const writes = request.mock.calls.filter(
        ([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I,
    )
    expect(writes).toHaveLength(1)
    expect(writes[0]?.[0].data).toMatchObject({
        direction: 'unit-to-etalon',
        scope: 'one',
        sourceUnitId: 13,
        etalonId: 8,
        expectedRevision: 9,
        mask: 5,
        expectedPreviewSha256: hash,
    })
    expect(writes[0]?.[0].data).not.toHaveProperty('targetUnitId')
    const readback = request.mock.calls.slice(request.mock.calls.indexOf(writes[0]!) + 1)
    expect(readback.map(([a]) => [a.method, a.data])).toEqual(
        expect.arrayContaining([
            [apiMethods.getEtalon, {etalonId: 8, includeReportOptions: false}],
            [apiMethods.readEtalonCfgDsR15F, {kind: 'etalon', id: 8, integrated: true}],
            [apiMethods.readEtalonDsPictureR15FG, {kind: 'etalon', id: 8, integrated: true}],
        ]),
    )
    expect(readback.some(([a]) => a.method === apiMethods.getProperties)).toBe(false)
})

test('предпросмотр показывает, что после обмена у эталона не будет задающего вала', async () => {
    const {user} = setup({reverseMasterShaftNo: null})
    const dialog = await openReverseUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(
        await dialog.findByText('Задающий вал эталона после обновления: не выбран.'),
    ).toBeInTheDocument()
})

test('обратный предпросмотр объясняет отказ, если задающего вала не будет в составе', async () => {
    const {user, request} = setup({rejectPreview: () => 'R15I_REVERSE_MASTER_SHAFT_UNRESOLVED'})
    const dialog = await openReverseUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(
        await dialog.findByText(
            'Задающего вала нет в итоговой конфигурации эталона. Проверьте выбранные решения.',
        ),
    ).toBeInTheDocument()
    expect(dialog.queryByRole('button', {name: 'Применить обновление'})).not.toBeInTheDocument()
    expect(
        request.mock.calls.some(([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I),
    ).toBe(false)
})

test('устаревший сервер не позволяет применить обратный план', async () => {
    const {user, request} = setup({supportsReverse: false})
    const dialog = await openReverseUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(
        await dialog.findByText(/Сервер не подтвердил сохранение имени связи эталона/),
    ).toBeInTheDocument()
    expect(dialog.queryByRole('button', {name: 'Применить обновление'})).not.toBeInTheDocument()
    expect(
        request.mock.calls.some(([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I),
    ).toBe(false)
})

test('отказ в праве обновить эталон останавливает запись и объясняет причину', async () => {
    const {user, request} = setup({
        applyError: new ApiResponseError('R15I_REVERSE_UPDATE_FORBIDDEN'),
    })
    const dialog = await openReverseUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    await user.click(await dialog.findByRole('button', {name: 'Применить обновление'}))
    expect(
        await dialog.findByText('Нет доступа для обновления эталона из агрегата.'),
    ).toBeInTheDocument()
    expect(dialog.queryByText(/Исход неизвестен/)).not.toBeInTheDocument()
    expect(
        request.mock.calls.filter(([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I),
    ).toHaveLength(1)
})

test('показывает план, отправляет один запрос записи с актуальной ревизией и читает результат', async () => {
    const {user, request} = setup()
    const renderedSchemeKeys = [
        queryKeys.equipment.schemeImages(13),
        queryKeys.home.concreteConfiguration(13),
    ]
    for (const key of renderedSchemeKeys) queryClient.setQueryData(key, [])
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('checkbox', {name: 'Диагностические состояния'}))
    await user.click(dialog.getByRole('checkbox', {name: 'Рисунки'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(await dialog.findByText(/Имя связи с эталоном/)).toBeInTheDocument()
    expect(dialog.getByText(/Насос 13/)).toBeInTheDocument()
    expect(
        request.mock.calls.filter(([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I),
    ).toHaveLength(0)
    await user.click(dialog.getByRole('button', {name: 'Применить обновление'}))
    expect(await dialog.findByText(/Контрольное чтение выполнено/)).toBeInTheDocument()
    await waitFor(() => {
        for (const key of renderedSchemeKeys)
            expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
    })
    const writes = request.mock.calls.filter(
        ([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I,
    )
    expect(writes).toHaveLength(1)
    expect(writes[0]?.[0].data).toMatchObject({
        etalonId: 8,
        expectedRevision: 9,
        direction: 'etalon-to-unit',
        mask: 7,
        scope: 'one',
        targetUnitId: 13,
        expectedPreviewSha256: hash,
    })
    expect(writes[0]?.[0].data).not.toHaveProperty('tcatalog')
    const methods = request.mock.calls.map(([a]) => a.method)
    const writeIndex = methods.indexOf(apiMethods.applyIntegratedEtalonUpdateR15I)
    expect(methods.slice(writeIndex + 1)).toContain(apiMethods.readEtalonCfgDsR15F)
    expect(methods.slice(writeIndex + 1)).toContain(apiMethods.readEtalonDsPictureR15FG)
})

test('предупреждает о серверном несовпадении числа блоков и блокирует запись', async () => {
    const {user, request} = setup({rejectPreview: () => 'R15F_CUNIT_BLOCK_DECISION_REQUIRED'})
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(await dialog.findByText(/Число блоков различается/)).toBeInTheDocument()
    expect(dialog.queryByRole('button', {name: 'Применить обновление'})).not.toBeInTheDocument()
    expect(
        request.mock.calls.some(([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I),
    ).toBe(false)
})

test('разное число блоков открывает три явных варианта без записи', async () => {
    const {user, request} = setup({
        source: {...snapshot, configuration: {...config, blocks: [{id: 'b'}, {id: 'b2'}]}},
    })
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(await dialog.findByRole('button', {name: 'Обновить совпадающие блоки'})).toBeEnabled()
    expect(dialog.getByRole('button', {name: 'Остановить обновление блоков'})).toBeEnabled()
    expect(dialog.getByRole('button', {name: 'Полное присваивание'})).toBeEnabled()
    expect(
        request.mock.calls.some(
            ([args]) => args.method === apiMethods.applyIntegratedEtalonUpdateR15I,
        ),
    ).toBe(false)
})

async function openFullAssignment(user: ReturnType<typeof userEvent.setup>) {
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    await user.click(await dialog.findByRole('button', {name: 'Полное присваивание'}))
    return dialog
}

const fullSource = {...snapshot, configuration: {...config, blocks: [{id: 'b'}, {id: 'b2'}]}}

test.each([
    ['выборочный обмен', apiMethods.applyIntegratedEtalonUpdateR15I, 'Применить обновление'],
    ['полное присваивание', apiMethods.applyModernFullIdokP2I, 'Подтвердить полное присваивание'],
] as const)(
    'запоздалый APPLY (%s) не запускает чтение в новой сессии',
    async (_, method, label) => {
        useSessionStore
            .getState()
            .setSession({user: {id: 1, login: 'first', name: 'Оператор 1'}, token: 'test'})
        let releaseWrite!: () => void
        const write = new Promise<void>((resolve) => {
            releaseWrite = resolve
        })
        const full = method === apiMethods.applyModernFullIdokP2I
        const {user, request, unmount} = setup({
            source: full ? fullSource : snapshot,
            applyBarrier: write,
        })
        const dialog = full ? await openFullAssignment(user) : await openUpdate(user)
        if (!full) {
            await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
            await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
        }
        await user.click(await dialog.findByRole('button', {name: label}))
        await waitFor(() =>
            expect(request.mock.calls.filter(([args]) => args.method === method)).toHaveLength(1),
        )
        const mutation = queryClient.getMutationCache().getAll().at(-1)

        unmount()
        useSessionStore.getState().clearSession()
        useSessionStore
            .getState()
            .setSession({user: {id: 2, login: 'second', name: 'Оператор 2'}, token: 'test'})
        request.mockClear()
        await act(async () => {
            releaseWrite()
            await write
        })
        await waitFor(() => expect(mutation?.state.status).toBe('success'))
        expect(request).not.toHaveBeenCalled()
    },
)

test('полное присваивание подтверждает карту предпросмотра и читает данные после потери ответа', async () => {
    const {user, request} = setup({source: fullSource, loseFullReply: true})
    const exchangeRoutesKey = queryKeys.database.etalonExchangeRoutes('unit', 13)
    queryClient.setQueryData(exchangeRoutesKey, [])
    const dialog = await openFullAssignment(user)
    expect(await dialog.findByText('REF_1 · Эталон насоса')).toBeVisible()
    expect(
        dialog.getByText(
            /Маршруты №17, №18, №19 останутся в архиве вместе с функциями и привязками к приборам/,
        ),
    ).toBeVisible()
    expect(dialog.getByText(/Рисунки агрегата заменятся рисунками эталона/)).toBeVisible()
    expect(dialog.getByText(/Схемы блоков заменятся схемами эталона/)).toBeVisible()
    expect(dialog.getByText(/семейство прибора и настройки редактора неизвестны/)).toBeVisible()
    expect(
        request.mock.calls.some(([args]) => args.method === apiMethods.applyModernFullIdokP2I),
    ).toBe(false)
    await user.click(dialog.getByRole('button', {name: 'Подтвердить полное присваивание'}))
    expect(
        await dialog.findByText(
            'Контрольное чтение подтвердило полное присваивание. История диагнозов доступна.',
        ),
    ).toBeVisible()
    await waitFor(() =>
        expect(queryClient.getQueryState(exchangeRoutesKey)?.isInvalidated).toBe(true),
    )
    const requests = request.mock.calls.map(([args]) => args)
    const writes = requests.filter(({method}) => method === apiMethods.applyModernFullIdokP2I)
    expect(writes).toHaveLength(1)
    expect(writes[0]?.data).toEqual({
        etalonId: 8,
        expectedRevision: 9,
        scope: 'one',
        targetUnitId: 13,
        cloneIdsByUnit: fullPreview.cloneIdsByUnit,
        expectedP2FEnvelopeSha256: fullPreview.envelopeSha256,
        confirm: 'apply-modern-full-idok',
    })
    const writeIndex = requests.indexOf(writes[0]!)
    expect(requests.slice(writeIndex + 1)).toEqual(
        expect.arrayContaining([
            expect.objectContaining({method: apiMethods.readModernFullIdokP2I, data: {uid: 13}}),
            expect.objectContaining({
                method: apiMethods.getDiagnosisHistory,
                data: expect.objectContaining({uid: 13}),
            }),
        ]),
    )
})

test('занятое название в плане полного присваивания объясняет запрет записи', async () => {
    const {user, request} = setup({
        source: fullSource,
        fullAssignmentUnavailable: 'AGGREGATE_COPY_NAME_DUPLICATE',
    })
    const dialog = await openFullAssignment(user)
    expect(await dialog.findByText(/название уже используется/)).toBeVisible()
    expect(dialog.getByRole('button', {name: 'Подтвердить полное присваивание'})).toBeDisabled()
    expect(
        request.mock.calls.some(([args]) => args.method === apiMethods.applyModernFullIdokP2I),
    ).toBe(false)
})

test('занятое после предпросмотра название не блокирует редактор агрегата', async () => {
    const {user, request} = setup({
        source: fullSource,
        withEditor: true,
        applyError: new ApiResponseError('AGGREGATE_COPY_NAME_DUPLICATE'),
    })
    await screen.findByLabelText('Редактор агрегата')
    fireEvent.contextMenu(await screen.findByRole('button', {name: /P13.*Насос 13/}))
    await user.click(await screen.findByRole('menuitem', {name: 'Свойства'}))
    const dialog = await openFullAssignment(user)
    await user.click(await dialog.findByRole('button', {name: 'Подтвердить полное присваивание'}))
    expect(await dialog.findByText(/название уже используется/)).toBeVisible()
    expect(dialog.queryByText(/Исход неизвестен/)).not.toBeInTheDocument()
    await user.click(dialog.getByRole('button', {name: 'Отмена'}))
    const properties = within(await screen.findByRole('dialog', {name: 'Свойства агрегата'}))
    expect(properties.getByRole('button', {name: 'Обновление данных'})).toBeEnabled()
    await user.click(properties.getByRole('button', {name: 'Выйти'}))
    expect(await screen.findByRole('textbox', {name: 'Название блока'})).toBeEnabled()
    const methods = request.mock.calls.map(([args]) => args.method)
    expect(methods.filter((m) => m === apiMethods.applyModernFullIdokP2I)).toHaveLength(1)
    expect(methods).not.toContain(apiMethods.readModernFullIdokP2I)
})

test('без ответа и подтверждения чтением исход полного присваивания остаётся неизвестным', async () => {
    const {user, request} = setup({source: fullSource, applyError: Error('TIMEOUT')})
    const dialog = await openFullAssignment(user)
    await user.click(await dialog.findByRole('button', {name: 'Подтвердить полное присваивание'}))
    expect(await dialog.findByText(/Исход неизвестен/)).toBeVisible()
    await user.click(dialog.getByRole('button', {name: 'Повторить чтение'}))
    const methods = request.mock.calls.map(([args]) => args.method)
    expect(methods.filter((m) => m === apiMethods.applyModernFullIdokP2I)).toHaveLength(1)
    expect(methods.filter((m) => m === apiMethods.readModernFullIdokP2I)).toHaveLength(2)
})

test('если сервер не поддерживает замену схем, подтверждение полного присваивания недоступно', async () => {
    const {user, request} = setup({
        source: fullSource,
        fullAssignmentUnavailable: 'IDOK_P2I_TARGET_SCHEMES_UNSUPPORTED',
    })
    const dialog = await openFullAssignment(user)
    expect(
        await dialog.findByText('Нужно согласовать перенос схем и рисунков рабочего агрегата.'),
    ).toBeVisible()
    expect(dialog.getByRole('button', {name: 'Подтвердить полное присваивание'})).toBeDisabled()
    await user.click(dialog.getByRole('button', {name: 'Отмена'}))
    expect(
        request.mock.calls.some(([args]) => args.method === apiMethods.applyModernFullIdokP2I),
    ).toBe(false)
})

test('после конфликта хеша запрашивает новый план и ждёт подтверждения', async () => {
    const {user, request} = setup({applyError: new ApiResponseError('R15I_PREVIEW_STALE')})
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    await user.click(await dialog.findByRole('button', {name: 'Применить обновление'}))
    expect(await dialog.findByText(/Предпросмотр устарел/)).toBeInTheDocument()
    await waitFor(() =>
        expect(
            request.mock.calls
                .filter(([a]) => a.method === apiMethods.previewIntegratedEtalonUpdateR15I)
                .map(([a]) => a.data),
        ).toEqual([
            expect.objectContaining({expectedRevision: 9}),
            expect.objectContaining({expectedRevision: 10}),
        ]),
    )
    expect(
        request.mock.calls.filter(([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I),
    ).toHaveLength(1)
})

test('при потере ответа выполняет чтение и не повторяет запись', async () => {
    const {user, request} = setup({applyError: new Error('request timed out')})
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    await user.click(await dialog.findByRole('button', {name: 'Применить обновление'}))
    expect(await dialog.findByText(/Исход неизвестен/)).toBeInTheDocument()
    await user.click(dialog.getByRole('button', {name: 'Повторить чтение'}))
    expect(await dialog.findByText(/Исход неизвестен/)).toBeInTheDocument()
    const methods = request.mock.calls.map(([a]) => a.method)
    expect(
        methods.slice(methods.indexOf(apiMethods.applyIntegratedEtalonUpdateR15I) + 1),
    ).toContain(apiMethods.readEtalonCfgDsR15F)
    expect(methods.filter((m) => m === apiMethods.applyIntegratedEtalonUpdateR15I)).toHaveLength(1)
    expect(dialog.queryByRole('button', {name: 'Применить обновление'})).not.toBeInTheDocument()
})

test('запрашивает план ДС по рабочим карточкам без устаревшего маркера', async () => {
    const {user, request} = setup({
        source: {...snapshot, diesEditableDiagnosticStatesV1: undefined},
    })
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Диагностические состояния'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(await dialog.findByRole('button', {name: 'Применить обновление'})).toBeEnabled()
    expect(
        request.mock.calls.some(([a]) => a.method === apiMethods.previewIntegratedEtalonUpdateR15I),
    ).toBe(true)
})

test('останавливает запись, если снимки не подтверждают вложенное решение сервера', async () => {
    const {user, request} = setup({rejectPreview: () => 'R15F_NESTED_DECISION_REQUIRED:blocks[99]'})
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(await dialog.findByText(/Не удалось подтвердить, к каким элементам/)).toBeInTheDocument()
    expect(dialog.queryByRole('button', {name: 'Заменить вложенный набор'})).not.toBeInTheDocument()
    expect(
        request.mock.calls.some(([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I),
    ).toBe(false)
})

test('совмещает замену вложенного набора с рисунками по итоговому плану', async () => {
    const {user, request} = setup({source: structuralSnapshot, rejectPreview: chooseBlockSet})
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('checkbox', {name: 'Рисунки'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(await dialog.findByText('Валы — в эталоне 2, в агрегате 1')).toBeInTheDocument()
    await user.click(dialog.getByRole('button', {name: 'Заменить вложенный набор'}))
    expect(
        await dialog.findByText(
            /Замена вложенных наборов блоков включает диагностические состояния/,
        ),
    ).toBeInTheDocument()
    await user.click(dialog.getByRole('button', {name: 'Применить обновление'}))
    expect(await dialog.findByText(/Контрольное чтение выполнено/)).toBeInTheDocument()
    expect(
        request.mock.calls
            .filter(([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I)
            .map(([a]) => a.data),
    ).toEqual([
        expect.objectContaining({
            mask: 5,
            optionsByUnit: {
                '13': {
                    picture: {nestedDecisions: {'blocks[0]': 'IDYES'}},
                    cfgDs: {nestedDecisions: {'blocks[0]': 'IDYES'}},
                },
            },
        }),
    ])
})

test('применяет рисунки отдельно с явным решением сохранить вложенный набор', async () => {
    const {user, request} = setup({source: structuralSnapshot, rejectPreview: chooseBlockSet})
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Рисунки'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    await user.click(await dialog.findByRole('button', {name: 'Сохранить рабочий набор'}))
    expect(dialog.queryByRole('button', {name: 'Заменить вложенный набор'})).not.toBeInTheDocument()
    await user.click(await dialog.findByRole('button', {name: 'Применить обновление'}))
    expect(await dialog.findByText(/Контрольное чтение выполнено/)).toBeInTheDocument()
    expect(
        request.mock.calls
            .filter(([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I)
            .map(([a]) => a.data),
    ).toEqual([
        expect.objectContaining({
            mask: 1,
            optionsByUnit: {'13': {picture: {nestedDecisions: {'blocks[0]': 'IDNO'}}}},
        }),
    ])
})

test('сбрасывает подтверждённый пользователем вложенный выбор при смене конфигурации во время предпросмотра', async () => {
    const {user, request} = setup({
        source: structuralSnapshot,
        rejectPreview: chooseBlockSet,
        changeAfterChoice: true,
    })
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    await user.click(await dialog.findByRole('button', {name: 'Сохранить рабочий набор'}))
    expect(
        await dialog.findByText(/Конфигурация агрегата изменилась во время подготовки/),
    ).toBeInTheDocument()
    expect(dialog.queryByRole('button', {name: 'Применить обновление'})).not.toBeInTheDocument()
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(await dialog.findByRole('button', {name: 'Сохранить рабочий набор'})).toBeInTheDocument()
    expect(
        request.mock.calls
            .filter(([a]) => a.method === apiMethods.previewIntegratedEtalonUpdateR15I)
            .at(-1)?.[0].data,
    ).not.toHaveProperty('optionsByUnit')
})

test('решение по довескам рисунка использует идентификаторы валов обеих сторон', async () => {
    const cfg = {
        ...config,
        shafts: [{id: 'source-shaft', block: 'b', number: 8}],
        supplements: [{id: 'supplement', shaftId: 'source-shaft'}],
    }
    const {user, request} = setup({
        source: {...snapshot, configuration: cfg},
        rejectPreview: (data) =>
            data.optionsByUnit ? undefined : 'R15FG_SUPPLEMENT_DECISION_REQUIRED:supplements:s',
    })
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Рисунки'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(await dialog.findByText(/Вал № 8 \(source-shaft\) → s/)).toBeInTheDocument()
    await user.click(dialog.getByRole('button', {name: 'Сохранить рабочий набор'}))
    await user.click(await dialog.findByRole('button', {name: 'Применить обновление'}))
    expect(await dialog.findByText(/Контрольное чтение выполнено/)).toBeInTheDocument()
    expect(
        request.mock.calls.find(
            ([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I,
        )?.[0].data,
    ).toMatchObject({
        optionsByUnit: {'13': {picture: {nestedDecisions: {'supplements:s': 'IDNO'}}}},
    })
})

async function updateFromWorkspace(user: ReturnType<typeof userEvent.setup>) {
    await screen.findByLabelText('Редактор агрегата')
    fireEvent.contextMenu(await screen.findByRole('button', {name: /P13.*Насос 13/}))
    await user.click(await screen.findByRole('menuitem', {name: 'Свойства'}))
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    await user.click(await dialog.findByRole('button', {name: 'Применить обновление'}))
    return dialog
}

async function closeWorkspaceDialogs(
    user: ReturnType<typeof userEvent.setup>,
    dialog: ReturnType<typeof within>,
) {
    await waitFor(() => expect(dialog.getAllByRole('button', {name: 'Закрыть'})[0]).toBeEnabled())
    await user.click(dialog.getAllByRole('button', {name: 'Закрыть'})[0]!)
    const properties = within(await screen.findByRole('dialog', {name: 'Свойства агрегата'}))
    await user.click(properties.getByRole('button', {name: 'Выйти'}))
}

test('рабочая база закрывает старый редактор при отказе чтения и открывает его со свежими данными', async () => {
    const {user} = setup({withEditor: true, failEditorOnce: true})
    const dialog = await updateFromWorkspace(user)
    await dialog.findByText(/Контрольное чтение выполнено/)
    await closeWorkspaceDialogs(user, dialog)
    expect(screen.queryByLabelText('Редактор агрегата')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Перечитать агрегат'}))
    expect(await screen.findByRole('button', {name: 'Обновлённый блок'})).toBeInTheDocument()
})

test('черновик редактора блокирует обмен и сохраняет введённое название', async () => {
    const {user, request} = setup({withEditor: true})
    const name = await screen.findByRole('textbox', {name: 'Название блока'})
    await user.type(name, ' изменён')
    fireEvent.contextMenu(await screen.findByRole('button', {name: /P13.*Насос 13/}))
    await user.click(await screen.findByRole('menuitem', {name: 'Свойства'}))
    expect(await screen.findByRole('button', {name: 'Обновление данных'})).toBeDisabled()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
    expect(name).toHaveValue('Исходный блок изменён')
    expect(request.mock.calls.some(([a]) => a.method === apiMethods.listEtalons)).toBe(false)
})

test('архивирование эталона до записи не оставляет редактор заблокированным', async () => {
    const {user, request} = setup({
        withEditor: true,
        applyError: new ApiResponseError('R15I_ETALON_NOT_FOUND'),
    })
    const dialog = await updateFromWorkspace(user)
    expect(await dialog.findByText(/Эталон больше недоступен/)).toBeInTheDocument()
    expect(await dialog.findByText(/В каталоге нет доступных эталонов/)).toBeInTheDocument()
    expect(dialog.queryByText(/Исход неизвестен/)).not.toBeInTheDocument()
    await user.click(dialog.getByRole('button', {name: 'Отмена'}))
    const properties = within(await screen.findByRole('dialog', {name: 'Свойства агрегата'}))
    await user.click(properties.getByRole('button', {name: 'Выйти'}))
    expect(await screen.findByRole('button', {name: 'Исходный блок'})).toBeInTheDocument()
    const methods = request.mock.calls.map(([a]) => a.method)
    expect(
        methods.slice(methods.indexOf(apiMethods.applyIntegratedEtalonUpdateR15I) + 1),
    ).not.toContain(apiMethods.readEtalonCfgDsR15F)
})

test('после изменения состава до записи доступен новый план и редактор агрегата', async () => {
    const {user, request} = setup({
        withEditor: true,
        applyError: new ApiResponseError('R15F_NESTED_DECISION_REQUIRED:blocks[0]'),
    })
    const dialog = await updateFromWorkspace(user)
    expect(await dialog.findByText(/Состав изменился/)).toBeVisible()
    expect(dialog.getByRole('button', {name: 'Предпросмотр'})).toBeEnabled()
    await user.click(dialog.getByRole('button', {name: 'Отмена'}))
    const properties = within(await screen.findByRole('dialog', {name: 'Свойства агрегата'}))
    await user.click(properties.getByRole('button', {name: 'Выйти'}))
    expect(await screen.findByRole('button', {name: 'Исходный блок'})).toBeInTheDocument()
    expect(
        request.mock.calls.filter(([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I),
    ).toHaveLength(1)
})

test('рабочая база не открывает старый редактор, пока чтение после тайм-аута показывает старый снимок', async () => {
    const {user, request, commit} = setup({
        withEditor: true,
        delayCommit: true,
        applyError: new Error('request timed out'),
    })
    const dialog = await updateFromWorkspace(user)
    await dialog.findByText(/Исход неизвестен/)
    await closeWorkspaceDialogs(user, dialog)
    const reread = screen.getByRole('button', {name: 'Перечитать агрегат'})
    await user.click(reread)
    expect(
        await screen.findByText(/Исход обновления из эталона пока неизвестен/),
    ).toBeInTheDocument()
    expect(screen.queryByLabelText('Редактор агрегата')).not.toBeInTheDocument()
    commit()
    await user.click(screen.getByRole('button', {name: 'Перечитать агрегат'}))
    expect(await screen.findByRole('button', {name: 'Обновлённый блок'})).toBeInTheDocument()
    expect(
        request.mock.calls.filter(([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I),
    ).toHaveLength(1)
})

test('кнопка «Все» включает четыре категории, а при закрытии сохраняются выбор и направление', async () => {
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Тест'}, token: 'test'})
    const {user, request} = setup()
    await user.click(await screen.findByRole('button', {name: 'Обновление данных'}))
    const dialog = within(screen.getByRole('dialog', {name: 'Обновить из эталона'}))
    expect(dialog.getByRole('checkbox', {name: 'Рисунки'})).toBeChecked()
    expect(dialog.getAllByRole('checkbox', {checked: true})).toHaveLength(1)
    await user.dblClick(dialog.getByRole('button', {name: 'Все'}))
    expect(dialog.getAllByRole('checkbox', {checked: true})).toHaveLength(4)
    await user.click(dialog.getByRole('radio', {name: 'Из агрегата в эталон'}))
    await user.click(dialog.getByRole('button', {name: 'Отмена'}))
    await user.click(await screen.findByRole('button', {name: 'Обновление данных'}))
    const reopened = within(screen.getByRole('dialog', {name: 'Обновить эталон из агрегата'}))
    expect(reopened.getAllByRole('checkbox', {checked: true})).toHaveLength(4)
    expect(
        request.mock.calls.some(([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I),
    ).toBe(false)
})

test('находит источник по полю «Эталон» и останавливается, если при чтении это поле изменилось', async () => {
    const {user, request} = setup({matched: true})
    await user.click(await screen.findByRole('button', {name: 'Обновление данных'}))
    const dialog = within(screen.getByRole('dialog', {name: 'Обновить из эталона'}))
    const combo = dialog.getByRole('combobox', {name: 'Эталон'})
    await waitFor(() => expect(combo).toHaveTextContent('Прежнее имя'))
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(await dialog.findByText(/Поле «Эталон» изменилось/)).toBeVisible()
    expect(request.mock.calls.find(([a]) => a.method === apiMethods.getEtalon)?.[0].data).toEqual({
        etalonId: 8,
        includeReportOptions: false,
    })
    expect(
        request.mock.calls.some(([a]) => a.method === apiMethods.previewIntegratedEtalonUpdateR15I),
    ).toBe(false)
})

test('из карточки эталона нет смены направления и источника, другая ревизия блокирует обмен', async () => {
    const {user, request} = setup({fixed: {etalonId: 8, revision: 7}})
    const dialog = within(screen.getByRole('dialog', {name: 'Обновить из эталона'}))
    expect(dialog.queryByRole('radio')).not.toBeInTheDocument()
    expect(dialog.queryByRole('combobox')).not.toBeInTheDocument()
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(await dialog.findByText(/Ревизия эталона изменилась/)).toBeVisible()
    expect(request.mock.calls.map(([a]) => a.method)).toEqual([apiMethods.getEtalon])
})

test('подставляет сохранённые позиции маршрутов без ручного выбора', async () => {
    const {user} = setup({knownSlots: true})
    const dialog = await openUpdate(user)
    await user.click(dialog.getByRole('checkbox', {name: 'Маршруты'}))
    await waitFor(() =>
        expect(
            dialog.getByRole('combobox', {name: 'Целевой маршрут, позиция 0'}),
        ).toHaveTextContent('Рабочий специальный'),
    )
    expect(dialog.getByRole('combobox', {name: 'Целевой маршрут, позиция 1'})).toHaveTextContent(
        'Пусто',
    )
    expect(dialog.getByRole('button', {name: 'Предпросмотр'})).toBeEnabled()
})

test('отсутствующий эталон можно создать только в обратном направлении и после согласия', async () => {
    const {user, request} = setup()
    const forward = request.getMockImplementation()!
    const created = {
        ...summary,
        contractVersion: 1,
        sourceUnitId: 13,
        revision: 1,
        snapshot: {
            ...standardFixture,
            properties: {
                ...standardFixture.properties,
                templateName: props.properties.templateName,
            },
        },
    }
    request.mockImplementation(async (args, parse) => {
        switch (args.method) {
            case apiMethods.getAggregateCopySource:
                return parse({
                    sourceId: 13,
                    name: props.name,
                    snapshotSha256: before,
                    graphSha256: null,
                    configuration: {...standardFixture.configuration, possible_defects: []},
                    pictures: standardFixture.images,
                })
            case apiMethods.createEtalonFromUnit:
                return parse({...created, databaseWritePerformed: true})
            case apiMethods.getEtalon:
                return parse({...created, databaseWritePerformed: false})
            default:
                return forward(args, parse)
        }
    })
    await user.click(await screen.findByRole('button', {name: 'Обновление данных'}))
    const dialog = within(screen.getByRole('dialog', {name: 'Обновить из эталона'}))
    expect(await dialog.findByText('Эталон «Прежнее имя» не найден.')).toBeVisible()
    const preview = dialog.getByRole('button', {name: 'Предпросмотр'})
    await user.click(preview)
    expect(screen.queryByRole('dialog', {name: 'Создать новый эталон?'})).not.toBeInTheDocument()
    await user.click(dialog.getByRole('radio', {name: 'Из агрегата в эталон'}))
    await user.click(preview)
    await user.click(await screen.findByRole('button', {name: 'Нет'}))
    expect(request.mock.calls.some(([a]) => a.method === apiMethods.getAggregateCopySource)).toBe(
        false,
    )
    await user.click(preview)
    await user.click(await screen.findByRole('button', {name: 'Да'}))
    expect(await dialog.findByText(/Эталон «Прежнее имя» создан и перечитан/)).toBeVisible()
    const calls = request.mock.calls.map(([a]) => a)
    const creates = calls.filter((a) => a.method === apiMethods.createEtalonFromUnit)
    expect(creates).toHaveLength(1)
    expect(creates[0]!.data).toMatchObject({
        sourceUnitId: 13,
        missingTemplateName: 'Прежнее имя',
        snapshotSha256: before,
    })
    expect(
        calls.slice(calls.indexOf(creates[0]!) + 1).some((a) => a.method === apiMethods.getEtalon),
    ).toBe(true)
    expect(calls.some((a) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I)).toBe(false)
})

test('при смене автоматически найденного эталона нельзя применить план прежнего источника', async () => {
    const {user, request} = setup({
        matched: true,
        source: {
            ...snapshot,
            diesLegacyTemplateIdentityV1: {templateName: props.properties.templateName},
        },
    })
    await user.click(await screen.findByRole('button', {name: 'Обновление данных'}))
    const dialog = within(screen.getByRole('dialog', {name: 'Обновить из эталона'}))
    await waitFor(() => expect(dialog.getByRole('button', {name: 'Предпросмотр'})).toBeEnabled())
    await user.click(dialog.getByRole('button', {name: 'Предпросмотр'}))
    expect(await dialog.findByRole('button', {name: 'Применить обновление'})).toBeVisible()
    act(() => {
        queryClient.setQueryData(queryKeys.etalons, [
            {...etalon, etalonId: 31, templateName: props.properties.templateName},
        ])
    })
    await waitFor(() =>
        expect(
            dialog.queryByRole('button', {name: 'Применить обновление'}),
        ).not.toBeInTheDocument(),
    )
    expect(dialog.getByRole('button', {name: 'Предпросмотр'})).toBeEnabled()
    expect(
        request.mock.calls.some(([a]) => a.method === apiMethods.applyIntegratedEtalonUpdateR15I),
    ).toBe(false)
})
