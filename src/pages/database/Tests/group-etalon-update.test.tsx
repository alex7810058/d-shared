import {render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {defaultHierarchy, saveApplicationSettings} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'
import {unitFixture} from '@/features/equipment-tree/api/Tests/__fixtures__/equipment'
import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    queryClient,
    queryKeys,
} from '@/shared/api'

import {GroupEtalonUpdateDialog} from '../ui/actions/GroupEtalonUpdateDialog'
import {readExchangeProfile, saveExchangeProfile} from '../utils/exchange-profile'

const etalon = {etalonId: 8, name: 'Эталон насоса', revision: 7, archived: false}
const configuration = {
    blocks: [],
    shafts: [],
    fulcrums: [],
    bearings: [],
    transmissions: [],
    supplements: [],
}
const identity = {contractVersion: 1, source: 'explicit-operator-confirmed', templateName: 'PUMP'}
const members = [13, 14].map((unitId) => ({
    unitId,
    name: `Насос ${unitId}`,
    unitid: `P${unitId}`,
    enterprise: {id: 101, name: 'Завод'},
    room: {id: 102, name: 'Цех'},
}))
const binding = {enterpriseLevelId: 42, roomLevelId: 51}
const rosterHash = 'A'.repeat(64)
const planHash = 'B'.repeat(64)
const before = 'C'.repeat(64)
const after = 'D'.repeat(64)
const version = 'dies-etalon-r15i-atomic-masked-update.v1'
const routeHash = 'E'.repeat(64)
const routeIdFromEtalon = 401
const routeTypeId = 1071
const emptyMode = {routeId: null, routeTypeId: null, name: '', itemCount: 0, header: null}
const routeMode = {...emptyMode, routeId: routeIdFromEtalon, routeTypeId, name: 'Основной эталона'}
const newRoute = (uid: number) => ({
    id: uid + 100,
    uid,
    routeTypeId,
    name: routeMode.name,
    deletedAt: null,
    hadDeviceSnapshot: false,
    hasExternalDeviceBinding: false,
    externalDeviceBindingSha256: before,
    routeContentSha256: routeHash,
    header: {targetDeviceTypeCode: null, std3300EditorConfig: null},
    items: [],
})
const routeOptions = [
    {slot: 0, targetRouteId: null, routeTypeId, confirmEmptySourceClear: false},
    {slot: 1, targetRouteId: null, routeTypeId: null, confirmEmptySourceClear: false},
    {slot: 2, targetRouteId: null, routeTypeId: null, confirmEmptySourceClear: false},
]

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})

function mockExchange(routes: boolean, condition: string) {
    let saved = false

    const changes = (unitId: number) => condition !== 'потеря ответа' || unitId === 13
    return vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        const data = args.data as Record<string, unknown> | undefined
        switch (args.method) {
            case apiMethods.listEtalons:
                return parse({contractVersion: 1, items: [etalon]})
            case apiMethods.getEtalon:
                return parse({
                    ...etalon,
                    databaseWritePerformed: false,
                    contractVersion: 1,
                    snapshot: {
                        version: 1,
                        configuration,
                        properties: {},
                        diesLegacyTemplateIdentityV1: identity,
                    },
                })
            case apiMethods.readIntegratedEtalonPlacementsR15I:
                return parse({
                    levels: [
                        {id: 42, name: 'Уровень А'},
                        {id: 51, name: 'Уровень Б'},
                    ],
                    placements: [
                        {id: 101, parent_id: null, level: 42, name: 'Завод'},
                        {id: 102, parent_id: 101, level: 51, name: 'Цех'},
                    ],
                })
            case apiMethods.getList:
                if (args.iface === apiIfaces.unit && args.where) {
                    const target = members.find(({unitId}) => args.where === `id = ${unitId}`)!
                    return parse([
                        {
                            ...unitFixture,
                            id: target.unitId,
                            name: target.name,
                            unitid: target.unitid,
                        },
                    ])
                }
                return parse([
                    ...members.map(({unitId: id, name, unitid}) => ({
                        id,
                        name,
                        unitid,
                        placement_id: 102,
                    })),
                    {id: 20, name: 'В другом помещении', unitid: 'P20', placement_id: 103},
                    {
                        id: 21,
                        name: 'Удалён',
                        unitid: 'P21',
                        placement_id: 102,
                        deleted_at: '2026-01-01',
                    },
                ])
            case apiMethods.readIntegratedEtalonTargetsR15I:
                return parse({
                    contractVersion: version,
                    operation: 'select',
                    etalonId: 8,
                    revision: 7,
                    scope: data?.scope,
                    scopePlacementId: data?.scopePlacementId ?? null,
                    placementLevelBinding: binding,
                    templateName: 'PUMP',
                    members,
                    selectionSha256: rosterHash,
                    readOnly: true,
                    databaseWritePerformed: false,
                })
            case apiMethods.readEtalonCfgDsR15F: {
                const target = members.find(({unitId}) => unitId === data?.id)!
                return parse({
                    contractVersion: 'dies-etalon-r15f-source-exact-cfg-ds.v1',
                    operation: 'readback',
                    id: target.unitId,
                    kind: 'unit',
                    readOnly: true,
                    configuration,
                    configurationSha256:
                        saved && !routes && changes(target.unitId) ? after : before,
                    topMetaSha256: before,
                    diagnosticStatesInitialized: false,
                    dsSha256: before,
                    dsCount: null,
                    identity: {id: target.unitId, name: target.name, unitid: target.unitid},
                })
            }
            case apiMethods.getOne: {
                const target = members.find(({unitId}) => unitId === data?.id)!
                return parse({id: target.unitId, name: target.name, unitid: target.unitid})
            }
            case apiMethods.readEtalonRouteR15H: {
                const kind = data?.kind
                const id = Number(data?.id)
                return parse({
                    contractVersion: 'dies-etalon-r15h-three-route-copy.v1',
                    operation: 'readback',
                    kind,
                    id,
                    readOnly: true,
                    databaseWritePerformed: false,
                    routeSha256: saved ? after : before,
                    ...(kind === 'etalon'
                        ? {
                              revision: 7,
                              initialized: true,
                              sourceUnitId: 88,
                              unassignedRoutesCount: 0,
                              unassignedRoutesSha256: before,
                              modes: [
                                  {...routeMode, slot: 0},
                                  {...emptyMode, slot: 1},
                                  {...emptyMode, slot: 2},
                              ],
                          }
                        : {
                              workingRouteSlots:
                                  saved || id === 14
                                      ? [saved ? newRoute(id).id : null, null, null].map(
                                            (workingRouteId, slot) => ({slot, workingRouteId}),
                                        )
                                      : undefined,
                              routes: saved ? [newRoute(id)] : [],
                          }),
                })
            }
            case apiMethods.applyIntegratedEtalonUpdateR15I:
            case apiMethods.previewIntegratedEtalonUpdateR15I: {
                if (args.method === apiMethods.applyIntegratedEtalonUpdateR15I) {
                    if (condition === 'устаревший состав')
                        throw new ApiResponseError('R15I_SELECTION_STALE')
                    if (condition === 'изменение состава блока')
                        throw new ApiResponseError('R15F_SUPPLEMENT_DECISION_REQUIRED:s')
                    saved = true
                    if (condition === 'потеря ответа') throw Error('Ответ сервера потерян')
                }
                const single = data?.scope === 'one'
                const ids = single ? [Number(data.targetUnitId)] : [13, 14]
                const stages = ids.map((unitId) =>
                    routes
                        ? {
                              unitId,
                              stage: 'Route',
                              previewSha256: before,
                              changedCount: 0,
                              wouldChangeCount: 1,
                              externalDeviceBindingsUntouched: true,
                              beforeWorkingRoutesSha256: before,
                              sourceRoutesSha256: before,
                              skipReason: null,
                              sourceModes: routeOptions.map(({slot}) => ({
                                  slot,
                                  sourceRouteId: slot === 0 ? routeIdFromEtalon : null,
                                  sourceRouteTypeId: slot === 0 ? routeTypeId : null,
                                  sourceItemCount: 0,
                              })),
                              modeOperations: routeOptions.map(({slot}) => ({
                                  slot,
                                  action: slot === 0 ? 'replace-archive-prior' : 'no-op',
                                  sourceRouteId: slot === 0 ? routeIdFromEtalon : null,
                                  targetRouteId: null,
                                  routeTypeId: slot === 0 ? routeTypeId : null,
                                  sourceItemCount: 0,
                                  ...(slot === 0
                                      ? {resultSha256: routeHash, name: routeMode.name}
                                      : {}),
                              })),
                          }
                        : {
                              unitId,
                              stage: 'CfgDs',
                              previewSha256: before,
                              changedCount: 0,
                              wouldChangeCount: Number(changes(unitId)),
                              omittedReferences: [],
                              memberReports: [
                                  {
                                      unitId,
                                      matchedBlocks: 0,
                                      cancelled: false,
                                      changed: changes(unitId),
                                      changedCfg: changes(unitId),
                                      changedDs: false,
                                      afterConfigSha256: changes(unitId) ? after : before,
                                      afterDsSha256: before,
                                      afterTopMetaSha256: before,
                                      afterDiagnosticStates: {contractVersion: 1, items: []},
                                      nestedFourSetClonedBlocks: [],
                                  },
                              ],
                          },
                )
                return parse({
                    contractVersion: version,
                    operation: saved ? 'apply' : 'preview',
                    direction: 'etalon-to-unit',
                    scope: data?.scope,
                    mask: routes ? 8 : 4,
                    stages: [routes ? 'Route' : 'CfgDs'],
                    etalonId: 8,
                    revision: 7,
                    finalRevision: 7,
                    memberCount: ids.length,
                    selectedUnitIds: ids,
                    selectionSha256: single ? undefined : rosterHash,
                    preliminary: stages,
                    performed: saved
                        ? stages.map((stage) => ({
                              ...stage,
                              changedCount: 1,
                              ...(routes
                                  ? {
                                        createdRoutes: [
                                            {
                                                slot: 0,
                                                newRouteId: stage.unitId + 100,
                                                priorRouteId: null,
                                                items: [],
                                            },
                                        ],
                                    }
                                  : {}),
                          }))
                        : [],
                    changedUnitIds: saved ? ids : [],
                    changedCount: saved ? ids.length : 0,
                    previewSha256: planHash,
                    databaseWritePerformed: saved,
                    readOnly: !saved,
                    atomicTransaction: saved,
                    independentReadbackRequired: true,
                })
            }
            default:
                throw Error(`Unexpected method ${args.method}`)
        }
    })
}

async function openSelection(
    user: ReturnType<typeof userEvent.setup>,
    close = vi.fn<() => void>(),
) {
    render(
        <AppProviders>
            <GroupEtalonUpdateDialog etalon={etalon} close={close} />
        </AppProviders>,
    )
    async function select(label: string, option: string) {
        await user.click(await screen.findByRole('combobox', {name: label}))
        await user.click(await screen.findByRole('option', {name: option}))
    }
    await select('Уровень предприятия', 'Уровень А · №42')
    await select('Уровень помещения', 'Уровень Б · №51')
    return select
}

test('при новых подписях выбор уровней сохраняет фактические названия и номера размещений', async () => {
    mockExchange(false, 'успешная запись')
    const user = userEvent.setup()
    const previous = useSessionStore.getState().user
    const id = 815
    useSessionStore.setState({user: {id, name: 'Оператор', login: 'test'}})
    saveApplicationSettings(id, {
        hierarchy: {plant: 'Площадка', house: 'Секция', unit: 'Механизм', object: 'Объект'},
    })
    const view = render(
        <AppProviders>
            <GroupEtalonUpdateDialog etalon={etalon} close={() => {}} />
        </AppProviders>,
    )
    try {
        for (const [name, option] of [
            ['Уровень «Площадка»', 'Уровень А · №42'],
            ['Уровень «Секция»', 'Уровень Б · №51'],
            ['Область обновления', 'Механизм'],
            ['Площадка', 'Завод · №101'],
            ['Секция', 'Цех · №102'],
            ['Механизм', 'P13 · Насос 13'],
        ] as const) {
            await user.click(await screen.findByRole('combobox', {name}))
            await user.click(await screen.findByRole('option', {name: option}))
        }
        expect(screen.getByRole('combobox', {name: 'Механизм'})).toHaveTextContent('P13 · Насос 13')
    } finally {
        view.unmount()
        useSessionStore.setState({user: previous})
        saveApplicationSettings(id, {hierarchy: defaultHierarchy})
    }
})

test.each([
    ['Конфигурация', 'успешная запись'],
    ['Маршруты', 'успешная запись'],
    ['Конфигурация', 'устаревший состав'],
    ['Конфигурация', 'изменение состава блока'],
    ['Конфигурация', 'потеря ответа'],
] as const)(
    'групповой обмен через свойства R13 в категории «%s» при условии «%s»',
    async (category, condition) => {
        const routes = category === 'Маршруты'
        const request = mockExchange(routes, condition)
        const user = userEvent.setup()
        for (const {unitId} of members)
            queryClient.setQueryData(queryKeys.database.aggregate(unitId), [
                {...unitFixture, name: 'Старый редактор'},
            ])
        const routeQueryKeys = [
            queryKeys.dataImport.bindingsRoot,
            ...members.flatMap(({unitId}) => [
                queryKeys.routesEditor.list(unitId, false),
                queryKeys.routesEditor.std500WorkingBaseRoutes(unitId),
                queryKeys.dataImport.routes(unitId),
            ]),
        ]
        if (routes) for (const key of routeQueryKeys) queryClient.setQueryData(key, [])
        const select = await openSelection(user)
        await select('Область обновления', 'Помещение')
        await select('Предприятие', 'Завод · №101')
        await select('Помещение', 'Цех · №102')
        await user.click(screen.getByRole('button', {name: 'Показать получателей'}))
        const list = await screen.findByRole('list', {name: 'Получатели с сервера'})
        expect(within(list).getByText('P13 · Насос 13')).toBeVisible()
        expect(within(list).getByText('P14 · Насос 14')).toBeVisible()
        const pictures = screen.getByRole('checkbox', {name: 'Рисунки'})
        expect(pictures).toBeChecked()
        await user.click(pictures)
        await user.click(screen.getByRole('checkbox', {name: category}))
        if (routes) {
            const recipient = within(list).getAllByRole('listitem')[0]!
            for (const {slot} of routeOptions) {
                await user.click(
                    within(recipient).getByRole('combobox', {
                        name: `Целевой маршрут, позиция ${slot}`,
                    }),
                )
                await user.click(
                    await screen.findByRole('option', {
                        name: slot === 0 ? 'Создать новый маршрут' : 'Пусто',
                    }),
                )
            }
        }
        await user.click(screen.getByRole('button', {name: 'Построить предпросмотр'}))
        await user.click(await screen.findByRole('button', {name: 'Подтвердить и обновить группу'}))
        const stale = condition === 'устаревший состав' || condition === 'изменение состава блока'
        const lost = condition === 'потеря ответа'
        const message = stale
            ? condition === 'устаревший состав'
                ? /Эталон или состав группы изменился/
                : /Состав изменился/
            : lost
              ? 'Исход записи неизвестен.'
              : 'Контрольное чтение подтвердило план.'
        expect(await screen.findAllByText(message)).toHaveLength(stale ? 1 : 2)
        expect(routeQueryKeys.map((key) => queryClient.getQueryState(key)?.isInvalidated)).toEqual(
            routeQueryKeys.map(() => (routes ? true : undefined)),
        )
        expect(screen.queryByRole('button', {name: 'Подтвердить и обновить группу'})).toBeNull()
        if (lost)
            await user.click(screen.getByRole('button', {name: 'Повторить контрольное чтение'}))
        expect(await screen.findAllByText(message)).toHaveLength(stale ? 1 : 2)
        for (const {unitId, name} of members)
            expect(queryClient.getQueryData(queryKeys.database.aggregate(unitId))).toMatchObject([
                {id: unitId, name},
            ])
        const calls = request.mock.calls.map(([args]) => args)
        expect(
            calls
                .filter(({method}) => method === apiMethods.readIntegratedEtalonTargetsR15I)
                .map(({data}) => data),
        ).toEqual([
            {
                etalonId: 8,
                expectedRevision: 7,
                scope: 'room',
                scopePlacementId: 102,
                placementLevelBinding: binding,
            },
        ])
        const write = calls.findIndex(
            ({method}) => method === apiMethods.applyIntegratedEtalonUpdateR15I,
        )
        const applied = calls.filter(
            ({method}) => method === apiMethods.applyIntegratedEtalonUpdateR15I,
        )
        expect(applied).toHaveLength(1)
        expect(applied[0]?.data).toMatchObject({
            expectedPreviewSha256: planHash,
            expectedSelectionSha256: rosterHash,
            optionsByUnit: routes
                ? {13: {route: {slots: routeOptions}}, 14: {route: {slots: routeOptions}}}
                : {},
        })
        const reads = calls.slice(write + 1)
        const profileMethods = [apiMethods.getOne, apiMethods.readEtalonCfgDsR15F]
        expect(
            profileMethods.filter((method) => reads.some((read) => read.method === method)),
        ).toEqual(stale ? [] : profileMethods)
        expect(
            [
                ...new Set(
                    reads
                        .filter(({method}) => method === apiMethods.readEtalonRouteR15H)
                        .map(({data}) => (data as {id: number}).id),
                ),
            ].sort((left, right) => left - right),
        ).toEqual(routes ? [13, 14] : [])
    },
)

test('из карточки эталона обновляется один выбранный агрегат без поиска группы и повторного выбора эталона', async () => {
    const request = mockExchange(false, 'успешная запись')
    const user = userEvent.setup()
    const key = queryKeys.database.aggregateProperties(14)
    queryClient.setQueryData(key, {})
    const select = await openSelection(user)
    expect(screen.getByRole('combobox', {name: 'Область обновления'})).toHaveTextContent(
        'Один агрегат',
    )
    await select('Предприятие', 'Завод · №101')
    await select('Помещение', 'Цех · №102')
    await user.click(screen.getByRole('combobox', {name: 'Агрегат'}))
    const target = await screen.findByRole('option', {name: 'P14 · Насос 14'})
    expect(screen.getAllByRole('option')).toHaveLength(2)
    await user.click(target)
    await user.click(screen.getByRole('button', {name: 'Выбрать агрегат'}))
    expect(await screen.findByText('Рабочий агрегат P14 · Насос 14')).toBeVisible()
    expect(screen.queryByRole('radiogroup')).toBeNull()
    expect(screen.queryByRole('combobox')).toBeNull()
    await user.click(screen.getByRole('checkbox', {name: 'Рисунки'}))
    await user.click(screen.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(screen.getByRole('button', {name: 'Предпросмотр'}))
    await user.click(await screen.findByRole('button', {name: 'Применить обновление'}))
    expect(
        await screen.findByText('Контрольное чтение выполнено. Данные совпадают с планом.'),
    ).toBeVisible()
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
    const calls = request.mock.calls.map(([args]) => args)
    expect(
        calls.some(
            ({method}) =>
                method === apiMethods.readIntegratedEtalonTargetsR15I ||
                method === apiMethods.listEtalons,
        ),
    ).toBe(false)
    expect(
        calls.filter(({method}) => method === apiMethods.applyIntegratedEtalonUpdateR15I),
    ).toMatchObject([
        {
            data: {
                etalonId: 8,
                expectedRevision: 7,
                targetUnitId: 14,
                scope: 'one',
                mask: 4,
                direction: 'etalon-to-unit',
            },
        },
    ])
})

test('настройки группы сохраняются при отмене, повторное «Все» оставляет все категории отмеченными', async () => {
    const id = 71
    const previous = useSessionStore.getState().user
    useSessionStore.setState({user: {id, name: 'Оператор', login: 'operator'}})
    saveExchangeProfile(id, {direction: 'unit-to-etalon', mask: 2})
    try {
        const close = vi.fn<() => void>()
        const request = mockExchange(true, 'отмена')
        const user = userEvent.setup()
        const select = await openSelection(user, close)
        await select('Область обновления', 'Помещение')
        await select('Предприятие', 'Завод · №101')
        await select('Помещение', 'Цех · №102')
        await user.click(screen.getByRole('button', {name: 'Показать получателей'}))
        expect(
            await screen.findByRole('checkbox', {name: 'Диагностические состояния'}),
        ).toBeChecked()
        expect(screen.getByRole('checkbox', {name: 'Рисунки'})).not.toBeChecked()
        await user.dblClick(screen.getByRole('button', {name: 'Все'}))
        expect(screen.getAllByRole('checkbox', {checked: true})).toHaveLength(4)
        await user.keyboard('{Escape}')
        expect(close).toHaveBeenCalledOnce()
        expect(readExchangeProfile(id)).toMatchObject({
            mask: 15,
            direction: 'unit-to-etalon',
            enterprise: '101',
            room: '102',
            enterpriseLevel: '42',
            roomLevel: '51',
        })
        expect(
            request.mock.calls.some(
                ([{method}]) => method === apiMethods.applyIntegratedEtalonUpdateR15I,
            ),
        ).toBe(false)
    } finally {
        useSessionStore.setState({user: previous})
        localStorage.removeItem('diez.exchange.' + id)
    }
})

test('после перехода от предприятия ко всем предприятиям нельзя применить предыдущий план', async () => {
    const request = mockExchange(false, 'отмена')
    const user = userEvent.setup()
    const select = await openSelection(user)
    await select('Область обновления', 'Предприятие')
    await select('Предприятие', 'Завод · №101')
    expect(screen.queryByRole('combobox', {name: 'Помещение'})).toBeNull()
    await user.click(screen.getByRole('button', {name: 'Показать получателей'}))
    await user.click(await screen.findByRole('checkbox', {name: 'Рисунки'}))
    await user.click(screen.getByRole('checkbox', {name: 'Конфигурация'}))
    await user.click(screen.getByRole('button', {name: 'Построить предпросмотр'}))
    expect(await screen.findByRole('button', {name: 'Подтвердить и обновить группу'})).toBeEnabled()
    await select('Область обновления', 'Все предприятия')
    expect(screen.queryByRole('button', {name: 'Подтвердить и обновить группу'})).toBeNull()
    expect(screen.queryByRole('list', {name: 'Получатели с сервера'})).toBeNull()
    expect(screen.queryByRole('combobox', {name: 'Предприятие'})).toBeNull()
    await user.click(screen.getByRole('button', {name: 'Показать получателей'}))
    expect(await screen.findByRole('list', {name: 'Получатели с сервера'})).toBeVisible()
    const common = {etalonId: 8, expectedRevision: 7, placementLevelBinding: binding}
    const calls = request.mock.calls.map(([args]) => args)
    expect(
        calls
            .filter(({method}) => method === apiMethods.readIntegratedEtalonTargetsR15I)
            .map(({data}) => data),
    ).toEqual([
        {...common, scope: 'enterprise', scopePlacementId: 101},
        {...common, scope: 'all-enterprises'},
    ])
    expect(calls.some(({method}) => method === apiMethods.applyIntegratedEtalonUpdateR15I)).toBe(
        false,
    )
})
