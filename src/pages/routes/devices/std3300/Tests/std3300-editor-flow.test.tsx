import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    queryClient,
    queryKeys,
} from '@/shared/api'

import {unitWithNumbers} from '../../../Tests/fulcrum-fixture'

vi.mock('@/shared/api/unit-list', () => ({
    getUnitList: async () => [
        {id: 'unit:12', sourceId: '12', name: 'Насос', parentId: null, kind: 'unit', order: 0},
    ],
}))

vi.mock('@/features/equipment-tree/api/equipment-repository', () => ({
    equipmentRepository: {
        getPlacements: async () => [],
        getUnits: async () => [
            {id: 'unit:12', sourceId: '12', name: 'Насос', parentId: null, kind: 'unit', order: 0},
        ],
    },
}))

const saved = {
    id: 8,
    uid: 12,
    routeTypeId: 17,
    name: 'Обход',
    routeContractVersion: 5,
    targetDeviceTypeCode: 18,
    deviceSnapshot: null,
    deviceExtension: {
        kind: 'STD3300',
        contractVersion: 1,
        config: {usedChannels: 1, channelSensitivity1: null, channelSensitivity2: null},
    },
    items: [
        {
            id: 91,
            tagAddr: '91',
            enabled: true,
            sortOrder: 0,
            measurementConfig: {
                special: {
                    deviceType: 'STD3300',
                    inputKind: 'Signal',
                    mode: 'Ordinary',
                    fulcrumNo: 1,
                    direction: 'Vert',
                    unitChannelNo: null,
                    units: 'Accel',
                    scale: 'Linear',
                    upperFreq: 2000,
                    filterFreq: 5,
                    size: 32768,
                    avgCount: 0,
                    input: 'PlugAndPlay',
                    synchronization: 'Free',
                    signalValueType: 'Rms',
                    warnLimit: 20,
                    alarmLimit: 40,
                },
            },
        },
    ],
}
let router: ReturnType<typeof createMemoryRouter>
let differentAnalyzer: 'STD500' | 'STD3300' | null = null
const deleteSourceSha = 'A'.repeat(64)

type StandardMockConfig = 'standard' | 'special' | 'rms'
type StandardMockScope =
    | {kind: 'route'; fulcrumNumbers: number[]}
    | {kind: 'fulcrum'; fulcrumNo: number}
    | {kind: 'direction'; fulcrumNo: number; direction: 'Horz' | 'Vert' | 'Axial'}

function mockStandardRows(scope: StandardMockScope, template: StandardMockConfig) {
    const fulcrums = scope.kind === 'route' ? scope.fulcrumNumbers : [scope.fulcrumNo]
    const directions = scope.kind === 'direction' ? [scope.direction] : ['Horz', 'Vert', 'Axial']
    const profiles =
        template === 'standard'
            ? [
                  {upperFreq: 1000, size: 16384},
                  {upperFreq: 16000, size: 65536},
              ]
            : template === 'special'
              ? [{upperFreq: 2000, size: 32768}]
              : [{upperFreq: 1000, size: 16384}]
    return fulcrums
        .flatMap((fulcrumNo) =>
            directions.flatMap((direction) =>
                profiles.map((profile) => ({
                    ...saved.items[0]!.measurementConfig.special,
                    ...profile,
                    fulcrumNo,
                    direction,
                })),
            ),
        )
        .map((body, index) => ({
            id: -1 - index,
            tagAddr: null,
            enabled: true,
            sortOrder: index,
            measurementConfig: {[template]: body},
        }))
}

vi.mock('@/features/active-analyzer', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/features/active-analyzer')>()),
    useActiveAnalyzer: () => [
        differentAnalyzer
            ? {
                  id: '7',
                  name: differentAnalyzer,
                  model: differentAnalyzer,
                  family: differentAnalyzer,
              }
            : null,
        () => {},
    ],
}))

afterEach(() => {
    differentAnalyzer = null
    router.dispose()
    queryClient.clear()
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
})

function open(
    native = false,
    foreign = false,
    routePatch: Record<string, unknown> = {},
    fault?: {
        write: number
        kind:
            | 'reject'
            | 'unconfirmed'
            | 'kind-stale'
            | 'kind-sibling-edit'
            | 'standard-stale'
            | 'standard-dropped'
    },
    deletion: {diagnosis?: boolean; timeout?: boolean; soft?: boolean} = {},
    kindPreview?: () => Promise<void>,
    standard?: {kind: StandardMockConfig},
) {
    const kind = standard?.kind ?? 'special'
    const routeNames = {standard: 'Основной', special: 'Специальный', rms: 'СКЗ'}
    let selectedRoute: Record<string, unknown> | null = native
        ? {...saved, ...routePatch, deviceSnapshot: {deviceType: 'STD3300'}, deviceExtension: null}
        : foreign
          ? {
                ...saved,
                items: [
                    {
                        ...saved.items[0]!,
                        measurementConfig: {
                            special: {
                                ...saved.items[0]!.measurementConfig.special,
                                deviceType: 'STD510',
                                legacyDirectionField: 1,
                                legacyScaleField: 39,
                                legacyInputField: 8,
                                legacyGainField: 18,
                                legacySynchField: 161,
                            },
                        },
                    },
                ],
            }
          : {...saved, ...routePatch}
    const writes: unknown[] = []
    let loseReadback = false
    let sourceVersion = 'A'
    let kindPlan: Record<string, unknown> | null = null
    let kindAck: unknown
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        const data = request.data as {
            measureRoute: {items: typeof saved.items}
            std3300SemanticRouteMutation: {action: string}
            std3300SemanticRouteStandardReplace?: {
                template: StandardMockConfig
                scope: StandardMockScope
            }
        }
        switch (request.method) {
            case apiMethods.getList:
                return parse(
                    request.iface === apiIfaces.unit
                        ? [unitWithNumbers(12, [1])]
                        : request.iface === apiIfaces.catalog
                          ? [{id: 3, type: 'route'}]
                          : [{id: 17, catalog_id: 3, name: routeNames[kind]}],
                )
            case apiMethods.getDevices:
                return parse(
                    differentAnalyzer
                        ? [{id: 7, name: differentAnalyzer, physical_model: differentAnalyzer}]
                        : [],
                )
            case apiMethods.getUnits:
                return parse([{id: 12, channels: []}])
            case apiMethods.getStd3300FrontendCapabilities:
                return parse({
                    frontendApiContractVersion: 2,
                    scalarParameterEditingSupported: false,
                    ...(standard && {
                        editorCapabilities: {semanticRouteStandardReplaceContractVersion: 1},
                    }),
                })
            case apiMethods.getMeasureRoutes:
                if (loseReadback && request.iface === apiIfaces.hub) {
                    loseReadback = false
                    throw new Error('Соединение прервано')
                }
                return parse(selectedRoute ? [selectedRoute] : [])
            case apiMethods.previewDeleteMeasureRoute: {
                const items = selectedRoute?.items as typeof saved.items
                return parse({
                    success: true,
                    stage: 'route48-full-measure-route-delete-v1',
                    phase: 'preview',
                    readOnly: true,
                    uid: 12,
                    measureRouteId: 8,
                    routeName: 'Обход',
                    routeTypeId: 17,
                    targetDeviceTypeCode: selectedRoute?.targetDeviceTypeCode,
                    itemCount: items.length,
                    itemIds: items.map(({id}) => id),
                    bindingCount: items.length ? 1 : 0,
                    diagnosisRouteReferences: deletion.diagnosis || deletion.soft ? [127] : [],
                    diagnosisRouteItemReferences: deletion.diagnosis || deletion.soft ? [91] : [],
                    canDelete: !deletion.diagnosis,
                    ...(deletion.soft
                        ? {
                              deletionMode: 'logical-tombstone-preserve-history',
                              historicalReferencesPreserved: true,
                          }
                        : {}),
                    sourceSemanticSha256: deleteSourceSha,
                    databaseWriteCommandsSent: [],
                    deviceCommandsSent: [],
                    deviceIoStarted: false,
                })
            }
            case apiMethods.applyDeleteMeasureRoute: {
                writes.push(request.data)
                const count = (selectedRoute?.items as typeof saved.items | undefined)?.length ?? 0
                selectedRoute = null
                if (deletion.timeout) throw new Error('Сервер не ответил')
                return parse({
                    success: true,
                    stage: 'route48-full-measure-route-delete-v1',
                    phase: 'apply-readback',
                    uid: 12,
                    measureRouteId: 8,
                    deletedRouteId: 8,
                    routeDeleted: true,
                    measureRoutesDeleted: 1,
                    measureRouteItemsDeleted: deletion.soft ? 0 : count,
                    measureRouteDeviceBindingsDeleted: deletion.soft ? 0 : count ? 1 : 0,
                    ...(deletion.soft
                        ? {
                              deletionMode: 'logical-tombstone-preserve-history',
                              routeSoftDeleted: true,
                              historicalMeasureRouteItemsPreserved: count,
                              diagnosisRouteReferencesPreserved: 1,
                              diagnosisRouteItemReferencesPreserved: 1,
                          }
                        : {}),
                    sourceSemanticSha256: deleteSourceSha,
                    apiWriteReturned: true,
                    exactReadback: true,
                    databaseWriteCommandsSent: [
                        deletion.soft
                            ? 'tombstoneMeasureRoutePreservingDiagnosis'
                            : 'deleteMeasureRoute',
                    ],
                    deviceCommandsSent: [],
                    deviceIoStarted: false,
                    automaticRetryAllowed: false,
                    automaticResendAllowed: false,
                })
            }
            case apiMethods.previewStd3300FunctionKindChange: {
                await kindPreview?.()
                const input = request.data as {
                    itemId: number
                    targetKind: 'Signal' | 'Scalar'
                    targetMode: string
                }
                const items = selectedRoute?.items as typeof saved.items | undefined
                const current = items?.find(({id}) => id === input.itemId)
                if (!current) throw new Error('Функция для предпросмотра не найдена.')
                const plan = {
                    ...selectedRoute,
                    items: items?.map((item) =>
                        item.id !== current.id
                            ? item
                            : {
                                  ...current,
                                  measurementConfig: {
                                      special: {
                                          ...current.measurementConfig.special,
                                          ...('displayName' in current.measurementConfig.special
                                              ? {displayName: null}
                                              : {}),
                                          inputKind: input.targetKind,
                                          mode: input.targetMode,
                                          ...(input.targetKind === 'Scalar'
                                              ? {
                                                    units:
                                                        input.targetMode === 'Frequency'
                                                            ? 'Unknown'
                                                            : 'Speed',
                                                    ...(input.targetMode === 'Frequency'
                                                        ? {}
                                                        : {upperFreq: 1000, filterFreq: 2}),
                                                    input: null,
                                                    signalValueType: null,
                                                    synchronization: null,
                                                    warnLimit: 3,
                                                    alarmLimit: 5,
                                                }
                                              : {
                                                    units: 'Accel',
                                                    upperFreq: 16000,
                                                    filterFreq: 2,
                                                    input: 'PlugAndPlay',
                                                    signalValueType: 'Rms',
                                                    synchronization: 'Free',
                                                    warnLimit: 20,
                                                    alarmLimit: 40,
                                                }),
                                      },
                                  },
                              },
                    ),
                }
                const response = {
                    success: true,
                    readOnly: true,
                    stage: 'std3300-function-kind-v1',
                    uid: 12,
                    measureRouteId: 8,
                    targetItemId: current.id,
                    fromKind: current.measurementConfig.special.inputKind,
                    toKind: input.targetKind,
                    toMode: input.targetMode,
                    sourceSemanticSha256: sourceVersion.repeat(64),
                    planSemanticSha256: 'B'.repeat(64),
                    plannedMeasureRoute: plan,
                    itemIdPreserved: true,
                    deviceSnapshotPreserved: true,
                    deviceIoStarted: false,
                    databaseWriteCommandsSent: [],
                    otherItemCountUnchanged: plan.items!.length - 1,
                }
                kindPlan = plan
                kindAck = {
                    ...response,
                    readOnly: undefined,
                    phase: 'apply-readback',
                    itemId: current.id,
                    originalItemCount: plan.items!.length,
                    exactReadback: true,
                    databaseWriteCommandsSent: ['dies_route48_set_config'],
                    deviceCommandsSent: [],
                    automaticRetryAllowed: false,
                    automaticResendAllowed: false,
                }
                return parse(response)
            }
            case apiMethods.applyStd3300FunctionKindChange: {
                writes.push(request.data)
                if (fault?.kind === 'kind-stale') {
                    if (writes.length === fault.write) sourceVersion = 'C'
                    if (
                        typeof request.data !== 'object' ||
                        request.data === null ||
                        !('expectedSourceSemanticSha256' in request.data) ||
                        request.data.expectedSourceSemanticSha256 !== sourceVersion.repeat(64)
                    )
                        throw new ApiResponseError('STD3300_KIND_PREVIEW_STALE')
                }
                if (writes.length === fault?.write && fault.kind === 'reject')
                    throw new ApiResponseError('error: db not connected')
                selectedRoute = kindPlan
                if (
                    selectedRoute &&
                    writes.length === fault?.write &&
                    fault.kind === 'kind-sibling-edit'
                ) {
                    selectedRoute = {
                        ...selectedRoute,
                        items: (selectedRoute.items as typeof saved.items).map((item) =>
                            item.id === 92
                                ? {
                                      ...item,
                                      measurementConfig: {
                                          special: {
                                              ...item.measurementConfig.special,
                                              upperFreq: 8000,
                                          },
                                      },
                                  }
                                : item,
                        ),
                    }
                }
                if (writes.length === fault?.write && fault.kind === 'unconfirmed') {
                    loseReadback = true
                    throw new Error('Сервер не ответил')
                }
                return parse(kindAck)
            }
            case apiMethods.putMeasureRoute: {
                writes.push(request.data)
                const failure = writes.length === fault?.write ? fault.kind : undefined
                if (failure === 'reject') throw new ApiResponseError('error: db not connected')
                if (data.std3300SemanticRouteStandardReplace) {
                    if (failure === 'standard-dropped') throw new Error('Сервер не ответил')
                    if (failure === 'standard-stale')
                        throw new ApiResponseError('STD3300_STANDARD_REPLACE_STALE')
                    const {scope, template} = data.std3300SemanticRouteStandardReplace
                    const generated = mockStandardRows(scope, template)
                    const retained = data.measureRoute.items
                    const directionOrder: Record<string, number> = {Vert: 1, Horz: 2, Axial: 4}
                    const config = ({
                        measurementConfig,
                    }: (typeof retained | typeof generated)[number]) =>
                        Object.values(measurementConfig)[0]!
                    const items = [...retained, ...generated].sort((a, b) => {
                        const left = config(a)
                        const right = config(b)
                        return (
                            left.fulcrumNo - right.fulcrumNo ||
                            directionOrder[left.direction]! - directionOrder[right.direction]! ||
                            left.upperFreq - right.upperFreq
                        )
                    })
                    const previous = selectedRoute?.items as typeof retained | undefined
                    if (!previous) throw new Error('В тесте отсутствует сохранённый маршрут.')
                    const removed = previous.length - retained.length
                    selectedRoute = {
                        ...selectedRoute,
                        items: items.map((item, sortOrder) => ({
                            ...item,
                            id: item.id < 0 ? 100 - item.id : item.id,
                            sortOrder,
                        })),
                    }
                    if (failure === 'unconfirmed') {
                        loseReadback = true
                        throw new Error('Сервер не ответил')
                    }
                    return parse({
                        routeContractVersion: 5,
                        measureRoutesSaved: 1,
                        measureRouteItemsSaved: items.length,
                        measureRouteItemsDeleted: removed,
                        itemIdMap: Object.fromEntries(generated.map(({id}) => [id, 100 - id])),
                        routeIdMap: null,
                    })
                }
                const items = data.measureRoute.items
                const reorder =
                    !!kindPlan && data.std3300SemanticRouteMutation?.action === 'edit-item'
                const persisted = reorder
                    ? items.toSorted(
                          (a, b) =>
                              Number(a.measurementConfig.special.inputKind === 'Scalar') -
                              Number(b.measurementConfig.special.inputKind === 'Scalar'),
                      )
                    : items
                selectedRoute = items.length
                    ? {
                          ...saved,
                          items: persisted.map((item, index) => ({
                              ...item,
                              id: item.id < 0 ? 100 - item.id : item.id,
                              tagAddr: String(item.id),
                              sortOrder: reorder ? index : item.sortOrder,
                          })),
                      }
                    : null
                if (failure === 'unconfirmed') {
                    loseReadback = true
                    throw new Error('Сервер не ответил')
                }
                return parse({
                    routeContractVersion: 5,
                    measureRoutesSaved: items.length ? 1 : 0,
                    measureRoutesDeleted: items.length ? 0 : 1,
                    measureRouteItemsSaved: items.length,
                    measureRouteItemsDeleted: items.length ? 0 : 1,
                    routeDeleted: !items.length,
                    itemIdMap: items.some(({id}) => id < 0)
                        ? Object.fromEntries(
                              items.filter(({id}) => id < 0).map(({id}) => [id, 100 - id]),
                          )
                        : null,
                    routeIdMap: null,
                })
            }
            default:
                throw new Error('Неизвестный метод: ' + request.method)
        }
    })
    useSessionStore
        .getState()
        .setSession({user: {id: 1, name: 'Оператор', login: 'test'}, token: 'test'})
    router = createMemoryRouter(routes, {
        initialEntries: ['/routes?node=unit%3A12&route=8&function=91'],
    })
    render(<RouterProvider router={router} />, {wrapper: AppProviders})
    return writes
}

test.each(['спектр', 'скаляр', 'смена типа', 'смена режима'] as const)(
    'после преобразования Falcon показывает настройки СТД-3300, пишет только явную правку — %s',
    async (scenario) => {
        const spectrum = scenario === 'спектр'
        const inherited = {
            ...saved.items[0]!,
            measurementConfig: {
                standard: {
                    deviceType: 'STD3300',
                    legacyDeviceTypeField: 18,
                    legacyScaleField: 39,
                    legacyInputField: 8,
                    direction: 'Vert',
                    fulcrumNo: 1,
                    unitChannelNo: null,
                    upperFreq: 16000,
                    filterFreq: 5,
                    avgCount: 4,
                    displayName: 'Контроль',
                    legacyComment: '01вДВ8__ Функция;частота|[6/9]',
                    ...(spectrum
                        ? {
                              inputKind: 'Spectrum',
                              mode: 'Rounded',
                              legacyTypeField: 1,
                              legacyModeField: 2,
                              units: 'Accel',
                              size: 1600,
                          }
                        : {
                              inputKind: 'Scalar',
                              mode: 'Bearing',
                              legacyTypeField: 3,
                              legacyModeField: 20,
                              units: 'Defect',
                              size: 1,
                          }),
                },
            },
        }
        const neighbour = {
            ...inherited,
            id: 92,
            sortOrder: 1,
            measurementConfig: {standard: {...inherited.measurementConfig.standard, fulcrumNo: 2}},
        }
        const success = vi.spyOn(toast, 'success')
        const writes = open(false, false, {items: [inherited, neighbour]})
        const user = userEvent.setup()
        const panel = within(await screen.findByRole('form', {name: 'Параметры функции СТД-3300'}))
        const kind = panel.getByRole('combobox', {name: 'Тип данных:'})
        expect(kind).toHaveTextContent(spectrum ? 'СИГНАЛ' : 'ПАРАМЕТР')
        expect(panel.getByRole('combobox', {name: 'Режим снятия:'})).toHaveTextContent(
            spectrum ? 'ОГИБАЮЩАЯ' : 'СКЗ (волна)',
        )
        expect(panel.getByRole('textbox', {name: 'Комментарий'})).toHaveValue('частота')
        expect(panel.getByRole('textbox', {name: 'Имя в маршруте'})).toHaveValue('Контроль')
        const warning = panel.getByRole('spinbutton', {name: 'Нижняя (предупредительная)'})
        expect(warning).toHaveValue(6)
        const save = screen.getByRole('button', {name: 'Сохранить'})
        expect(save).toBeDisabled()
        if (scenario === 'смена типа') {
            await user.click(kind)
            await user.click(await screen.findByRole('option', {name: 'СИГНАЛ'}))
        } else if (scenario === 'смена режима') {
            await user.click(panel.getByRole('combobox', {name: 'Режим снятия:'}))
            await user.click(await screen.findByRole('option', {name: 'Пик (волна)'}))
        } else {
            await user.clear(warning)
            await user.type(warning, '7')
        }
        expect(writes).toHaveLength(0)
        await user.click(save)
        await waitFor(() => expect(success).toHaveBeenCalledWith('Маршрут сохранён.'))
        expect(writes).toHaveLength(1)
        const expected = {
            'смена типа': {inputKind: 'Signal', mode: 'Ordinary', size: 65536},
            'смена режима': {
                inputKind: 'Scalar',
                mode: 'WavePeak',
                units: 'Speed',
                filterFreq: 2,
                warnLimit: 3,
                alarmLimit: 5,
            },
            спектр: {
                inputKind: 'Signal',
                mode: 'Rounded',
                size: 8192,
                upperFreq: 16000,
                avgCount: 4,
                warnLimit: 7,
                alarmLimit: 9,
                filterFreq: 5,
                units: 'Accel',
            },
            скаляр: {
                inputKind: 'Scalar',
                mode: 'WaveRms',
                upperFreq: 1000,
                avgCount: 0,
                warnLimit: 7,
                alarmLimit: 9,
                filterFreq: 5,
                units: 'Accel',
            },
        }[scenario]
        const standard = {
            deviceType: 'STD3300',
            direction: 'Vert',
            fulcrumNo: 1,
            unitChannelNo: null,
            displayName: 'Контроль',
            frequencyComment: 'частота',
            ...expected,
        }
        expect(writes[0]).toMatchObject({
            std3300SemanticRouteMutation: {action: 'edit-item', targetItemId: 91},
            measureRoute: {
                items: [
                    {id: 91, measurementConfig: {standard}},
                    {id: 92, measurementConfig: neighbour.measurementConfig},
                ],
            },
        })
        expect(writes[0]).not.toHaveProperty(
            'measureRoute.items.0.measurementConfig.standard.legacyTypeField',
        )
        expect(save).toBeDisabled()
    },
)

test.each([false, true])(
    'смена типа обновляет ту же форму, наличие снимка: %s',
    async (native) => {
        const success = vi.spyOn(toast, 'success')
        const writes = open(native)
        const user = userEvent.setup()
        const form = await screen.findByRole('form', {name: 'Параметры функции СТД-3300'})
        const panel = within(form)
        await user.click(panel.getByRole('combobox', {name: 'Тип данных:'}))
        await user.click(await screen.findByRole('option', {name: 'ПАРАМЕТР'}))
        await waitFor(() =>
            expect(panel.getByRole('combobox', {name: 'Тип данных:'})).toHaveTextContent(
                'ПАРАМЕТР',
            ),
        )
        await waitFor(() =>
            expect(
                panel.getByRole('combobox', {name: 'Верхняя частота диапазона:'}),
            ).toHaveTextContent('1.0 кГц'),
        )
        expect(panel.queryByRole('combobox', {name: 'Вход датчика:'})).not.toBeInTheDocument()
        expect(panel.queryByRole('combobox', {name: 'Тип вычислений:'})).not.toBeInTheDocument()
        expect(panel.queryByRole('status')).not.toBeInTheDocument()
        expect(panel.getByRole('spinbutton', {name: 'Нижняя (предупредительная)'})).toHaveValue(3)
        expect(panel.getByRole('spinbutton', {name: 'Верхняя (аварийная)'})).toHaveValue(5)
        expect(writes).toHaveLength(0)
        await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
        expect(panel.getByRole('combobox', {name: 'Тип данных:'})).toHaveTextContent('СИГНАЛ')
        expect(writes).toHaveLength(0)
        await user.click(panel.getByRole('combobox', {name: 'Тип данных:'}))
        await user.click(await screen.findByRole('option', {name: 'ПАРАМЕТР'}))
        await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled())
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        await waitFor(() => expect(writes).toHaveLength(1))
        await waitFor(() =>
            expect(panel.getByRole('combobox', {name: 'Тип данных:'})).toBeEnabled(),
        )
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
        expect(writes[0]).toMatchObject({itemId: 91, targetKind: 'Scalar', targetMode: 'WaveRms'})
        expect(success).toHaveBeenCalledWith('Тип данных сохранён.')
        expect(panel.getByRole('combobox', {name: 'Тип данных:'})).toHaveTextContent('ПАРАМЕТР')
        expect(panel.queryByRole('combobox', {name: 'Вход датчика:'})).not.toBeInTheDocument()
        await user.click(panel.getByRole('combobox', {name: 'Тип данных:'}))
        await user.click(await screen.findByRole('option', {name: 'СИГНАЛ'}))
        await waitFor(() =>
            expect(
                panel.getByRole('combobox', {name: 'Верхняя частота диапазона:'}),
            ).toHaveTextContent('16.0 кГц'),
        )
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        await waitFor(() => expect(writes).toHaveLength(2))
        expect(writes[1]).toMatchObject({itemId: 91, targetKind: 'Signal', targetMode: 'Ordinary'})
    },
    15_000,
)

test('отклонённая смена типа показывает тост об ошибке', async () => {
    const error = vi.spyOn(toast, 'error')
    const success = vi.spyOn(toast, 'success')
    const writes = open(false, false, {}, {write: 1, kind: 'reject'})
    const user = userEvent.setup()
    await changeFrequency(user, '4000')
    await user.click(await screen.findByRole('combobox', {name: 'Тип данных:'}))
    await user.click(await screen.findByRole('option', {name: 'ПАРАМЕТР'}))
    const save = screen.getByRole('button', {name: 'Сохранить'})
    await waitFor(() => expect(save).toBeEnabled())
    await user.click(save)

    await waitFor(() =>
        expect(error).toHaveBeenCalledWith(
            'Не удалось подтвердить смену типа. Показаны актуальные данные маршрута.',
        ),
    )
    expect(success).not.toHaveBeenCalled()
    expect(writes).toHaveLength(1)
    expect(screen.getByRole('combobox', {name: 'Тип данных:'})).toHaveTextContent('СИГНАЛ')
    expect(screen.getByRole('combobox', {name: 'Верхняя частота диапазона:'})).toHaveTextContent(
        '4.0 кГц',
    )
})

test('режим частоты скрывает неприменимые поля в серверном предпросмотре', async () => {
    open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('combobox', {name: 'Тип данных:'}))
    await user.click(await screen.findByRole('option', {name: 'ПАРАМЕТР'}))
    const panel = await screen.findByRole('form', {name: 'Параметры функции СТД-3300'})
    await user.click(within(panel).getByRole('combobox', {name: 'Режим снятия:'}))
    await user.click(await screen.findByRole('option', {name: 'Частота (вращения)'}))
    await waitFor(() =>
        expect(
            within(panel).queryByRole('combobox', {name: 'Нижняя частота диапазона:'}),
        ).not.toBeInTheDocument(),
    )
    expect(
        within(panel).queryByRole('combobox', {name: 'Верхняя частота диапазона:'}),
    ).not.toBeInTheDocument()
    expect(
        within(panel).queryByRole('combobox', {name: 'Единицы вычисл.:'}),
    ).not.toBeInTheDocument()
})

test.each([
    {kind: 'Scalar', failure: undefined},
    {kind: 'Signal', failure: undefined},
    {kind: 'Scalar', failure: 'reject'},
    {kind: 'Scalar', failure: 'unconfirmed'},
] as const)(
    'сохраняет тип $kind и ручные параметры одним действием, сбой записи: $failure',
    async ({kind, failure}) => {
        const error = vi.spyOn(toast, 'error')
        const routePatch =
            kind === 'Signal'
                ? {
                      items: saved.items.map((item) => ({
                          ...item,
                          measurementConfig: {
                              special: {
                                  ...item.measurementConfig.special,
                                  inputKind: 'Scalar',
                                  mode: 'WaveRms',
                                  units: 'Speed',
                                  upperFreq: 1000,
                              },
                          },
                      })),
                  }
                : {}
        const writes = open(
            false,
            false,
            routePatch,
            failure ? {write: 2, kind: failure} : undefined,
        )
        const user = userEvent.setup()
        await changeFrequency(user, '8000')
        await user.click(screen.getByRole('combobox', {name: 'Тип данных:'}))
        await user.click(
            await screen.findByRole('option', {
                name: kind === 'Scalar' ? 'ПАРАМЕТР' : 'СИГНАЛ',
            }),
        )
        const frequency = () => screen.getByRole('combobox', {name: 'Верхняя частота диапазона:'})
        await waitFor(() => {
            expect(frequency()).toHaveTextContent(kind === 'Scalar' ? '1.0 кГц' : '16.0 кГц')
            expect(frequency()).toBeEnabled()
        })
        await changeFrequency(user, '4000')
        expect(writes).toHaveLength(0)
        const save = () => screen.getByRole('button', {name: 'Сохранить'})
        await user.click(save())
        await waitFor(() => expect(writes).toHaveLength(2))
        expect(writes[0]).toMatchObject({itemId: 91, targetKind: kind})
        const parameterWrite = {
            std3300SemanticRouteMutation: {action: 'edit-item', targetItemId: 91},
            measureRoute: {
                items: [{measurementConfig: {special: {inputKind: kind, upperFreq: 4000}}}],
            },
        }
        if (failure === 'reject') {
            await screen.findByText('Тип сохранён. Параметры остались в черновике.')
            await user.click(save())
        } else if (failure === 'unconfirmed') {
            const verify = await screen.findByRole('button', {name: 'Проверить сохранение'})
            await user.click(verify)
        }
        await waitFor(() => {
            expect(save()).toBeDisabled()
            expect(frequency()).toBeEnabled()
            expect(frequency()).toHaveTextContent('4.0 кГц')
        })
        expect(writes.slice(1)).toMatchObject(
            Array.from({length: failure === 'reject' ? 2 : 1}, () => parameterWrite),
        )
        expect(error.mock.calls.map(([message]) => message)).toEqual(
            failure
                ? [
                      failure === 'reject'
                          ? 'Тип сохранён. Параметры остались в черновике.'
                          : 'Тип сохранён. Результат записи параметров нужно проверить.',
                  ]
                : [],
        )
    },
    15_000,
)

test('при потере ответа смены типа проверяет её без записи и сохраняет ручной черновик', async () => {
    const writes = open(false, false, {}, {write: 1, kind: 'unconfirmed'})
    const user = userEvent.setup()
    await user.click(await screen.findByRole('combobox', {name: 'Тип данных:'}))
    await user.click(await screen.findByRole('option', {name: 'ПАРАМЕТР'}))
    const frequency = () => screen.getByRole('combobox', {name: 'Верхняя частота диапазона:'})
    await waitFor(() => expect(frequency()).toBeEnabled())
    await changeFrequency(user, '4000')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await user.click(await screen.findByRole('button', {name: 'Проверить сохранение'}))
    const save = await screen.findByRole('button', {name: 'Сохранить'})
    await waitFor(() => expect(save).toBeEnabled())
    expect(writes).toEqual([expect.objectContaining({itemId: 91, targetKind: 'Scalar'})])
    expect(frequency()).toHaveTextContent('4.0 кГц')
}, 15_000)

test('после устаревшего плана запрашивает новый предпросмотр и сохраняет ручную правку', async () => {
    const writes = open(false, false, {}, {write: 1, kind: 'kind-stale'})
    const user = userEvent.setup()
    const error = vi.spyOn(toast, 'error')
    await user.click(await screen.findByRole('combobox', {name: 'Тип данных:'}))
    await user.click(await screen.findByRole('option', {name: 'ПАРАМЕТР'}))
    await changeFrequency(user, '4000')

    const save = () => screen.getByRole('button', {name: 'Сохранить'})
    await user.click(save())
    await waitFor(() =>
        expect(error).toHaveBeenCalledWith(expect.stringContaining('Маршрут изменился')),
    )
    await waitFor(() => expect(save()).toBeEnabled())
    await user.click(save())
    await waitFor(() => expect(writes).toHaveLength(3))
    expect(writes[1]).toMatchObject({expectedSourceSemanticSha256: 'C'.repeat(64)})
    expect(writes[2]).toMatchObject({
        measureRoute: {
            items: [{measurementConfig: {special: {inputKind: 'Scalar', upperFreq: 4000}}}],
        },
    })
}, 15_000)

test('после параллельной правки соседа сохраняет тип и параметры выбранной функции', async () => {
    const writes = open(false, false, {items: twoFunctions}, {write: 1, kind: 'kind-sibling-edit'})
    const user = userEvent.setup()
    await changeFrequency(user, '4000')
    await user.click(await screen.findByRole('combobox', {name: 'Тип данных:'}))
    await user.click(await screen.findByRole('option', {name: 'ПАРАМЕТР'}))
    await changeFrequency(user, '2000')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(writes).toHaveLength(2))
    expect(writes[1]).toMatchObject({
        std3300SemanticRouteMutation: {action: 'edit-item', targetItemId: 91},
        measureRoute: {
            items: expect.arrayContaining([
                expect.objectContaining({
                    id: 91,
                    measurementConfig: {
                        special: expect.objectContaining({inputKind: 'Scalar', upperFreq: 2000}),
                    },
                }),
                expect.objectContaining({
                    id: 92,
                    measurementConfig: {
                        special: expect.objectContaining({inputKind: 'Signal', upperFreq: 8000}),
                    },
                }),
            ]),
        },
    })
    expect(await screen.findByRole('button', {name: /Си8000п/})).toBeVisible()
}, 15_000)

test('переход без сохранения сбрасывает смену типа выбранной функции', async () => {
    const writes = open(false, false, {items: twoFunctions})
    const user = userEvent.setup()
    const type = () => screen.getByRole('combobox', {name: 'Тип данных:'})
    await user.click(await screen.findByRole('combobox', {name: 'Тип данных:'}))
    await user.click(await screen.findByRole('option', {name: 'ПАРАМЕТР'}))
    await changeFrequency(user, '4000')
    await user.click(screen.getByRole('button', {name: /Си16000п/}))
    await user.click(await screen.findByRole('button', {name: 'Перейти без сохранения'}))
    await user.click(await screen.findByRole('button', {name: /Си2000п/}))

    expect(type()).toHaveTextContent('СИГНАЛ')
    expect(screen.getByRole('combobox', {name: 'Верхняя частота диапазона:'})).toHaveTextContent(
        '2.0 кГц',
    )
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(writes).toHaveLength(0)
}, 15_000)

test('смена типа оставляет черновик до подтверждения и сохраняет правки соседней функции', async () => {
    const writes = open(false, false, {items: twoFunctions})
    const user = userEvent.setup()
    await changeFrequency(user, '4000')
    await user.click(screen.getByRole('button', {name: /Си16000п/}))
    await changeFrequency(user, '8000')
    await user.click(screen.getByRole('button', {name: /Си2000п/}))

    const type = () => screen.getByRole('combobox', {name: 'Тип данных:'})
    const frequency = () => screen.getByRole('combobox', {name: 'Верхняя частота диапазона:'})
    const save = () => screen.getByRole('button', {name: 'Сохранить'})
    expect(type()).toBeEnabled()
    await user.click(type())
    await user.click(await screen.findByRole('option', {name: 'ПАРАМЕТР'}))
    await waitFor(() => expect(frequency()).toHaveTextContent('1.0 кГц'))
    await changeFrequency(user, '2000')
    await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
    expect(frequency()).toHaveTextContent('4.0 кГц')
    expect(writes).toHaveLength(0)

    await user.click(type())
    await user.click(await screen.findByRole('option', {name: 'ПАРАМЕТР'}))
    await waitFor(() => expect(save()).toBeEnabled())
    await user.click(save())
    await waitFor(() => expect(type()).toBeEnabled())
    expect(type()).toHaveTextContent('ПАРАМЕТР')
    expect(frequency()).toHaveTextContent('1.0 кГц')
    expect(writes).toEqual([expect.objectContaining({itemId: 91, targetKind: 'Scalar'})])

    await user.click(screen.getByRole('button', {name: /Си16000п/}))
    expect(frequency()).toHaveTextContent('8.0 кГц')
    await user.click(save())
    expect(await screen.findByRole('button', {name: /Си8000п/})).toBeVisible()
    expect(writes[1]).toMatchObject({
        std3300SemanticRouteMutation: {action: 'edit-item', targetItemId: 92},
        measureRoute: {
            items: expect.arrayContaining([
                expect.objectContaining({
                    id: 91,
                    measurementConfig: {
                        special: expect.objectContaining({inputKind: 'Scalar', upperFreq: 1000}),
                    },
                }),
            ]),
        },
    })
    expect(writes).toHaveLength(2)
}, 15_000)

test('у кнопки стандарта СТД-3300 одно пояснение для сохранённого маршрута', async () => {
    const writes = open()
    await screen.findByRole('combobox', {name: 'Вход датчика:'})
    const reason = 'Стандартный набор СТД-3300 доступен только при создании нового маршрута.'
    const button = screen.getByRole('button', {name: 'Стандартный маршрут'})
    expect(button).toBeDisabled()
    expect(button).toHaveAccessibleDescription(reason)
    const toolbar = within(screen.getByRole('toolbar', {name: 'Действия с функциями СТД-3300'}))
    const workingBase = toolbar.getByRole('button', {name: 'Загрузить маршрут из рабочей базы'})
    const etalon = toolbar.getByRole('button', {name: 'Загрузить маршрут из эталона'})
    expect(workingBase.parentElement?.nextElementSibling).toBe(etalon.parentElement)
    expect(screen.getByText(reason)).toHaveClass('sr-only')
    expect(screen.queryByText(/Замена состава этого маршрута/)).not.toBeInTheDocument()
    expect(writes).toHaveLength(0)
})

test('отмена пересоздания стандарта СТД-3300 не записывает маршрут', async () => {
    const writes = open(false, false, {}, undefined, {}, undefined, {kind: 'special'})
    const user = userEvent.setup()
    const button = await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await waitFor(() => expect(button).toBeEnabled())
    await user.click(button)
    const dialog = await screen.findByRole('dialog', {name: /маршрут СТД-3300.*заменить/i})
    await user.click(within(dialog).getByRole('button', {name: 'Оставить текущий'}))
    expect(writes).toHaveLength(0)
    expect(await screen.findByRole('button', {name: 'Вертикальное'})).toBeVisible()
})

test('подтверждение замены занятой опоры готовит черновик без записи', async () => {
    const writes = open(false, false, {}, undefined, {}, undefined, {kind: 'special'})
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Добавить опору'}))
    const selection = await screen.findByRole('dialog', {name: 'Добавить опору'})
    await user.click(within(selection).getByRole('button', {name: 'Добавить'}))
    const dialog = await screen.findByRole('dialog', {name: /на опоре 1 есть маршрут.*заменить/i})
    await user.click(within(dialog).getByRole('button', {name: 'Заменить'}))
    expect(await screen.findByRole('button', {name: 'Осевое'})).toBeVisible()
    expect(writes).toHaveLength(0)
    const actions = screen.getByRole('toolbar', {name: 'Действия маршрута'})
    expect(within(actions).getByRole('button', {name: 'Сохранить'})).toBeEnabled()
    await user.click(within(actions).getByRole('button', {name: 'Отменить изменения'}))
    expect(screen.queryByRole('button', {name: 'Осевое'})).not.toBeInTheDocument()
    expect(writes).toHaveLength(0)
})

test.each<StandardMockConfig>(['standard', 'special', 'rms'])(
    'пересоздаёт весь измерительный стандарт вида %s сразу после подтверждения',
    async (kind) => {
        const success = vi.spyOn(toast, 'success')
        const writes = open(false, false, {}, undefined, {}, undefined, {kind})
        const user = userEvent.setup()
        const standard = await screen.findByRole('button', {name: 'Стандартный маршрут'})
        await waitFor(() => expect(standard).toBeEnabled())
        await user.click(standard)
        expect(writes).toHaveLength(0)
        const dialog = within(
            await screen.findByRole('dialog', {name: /маршрут СТД-3300.*заменить/i}),
        )
        await user.click(dialog.getByRole('button', {name: 'Применить'}))
        await waitFor(() => expect(success).toHaveBeenCalledWith('Изменение маршрута сохранено.'))
        expect(await screen.findByRole('button', {name: 'Осевое'})).toBeVisible()
        expect(writes).toEqual([
            expect.objectContaining({
                uid: 12,
                measureRoute: {
                    id: 8,
                    uid: 12,
                    routeTypeId: 17,
                    name: 'Обход',
                    targetDeviceTypeCode: 18,
                    deviceExtension: {
                        ...saved.deviceExtension,
                        standardReplacementContractVersion: 1,
                    },
                    items: [],
                },
                std3300SemanticRouteStandardReplace: {
                    contractVersion: 1,
                    expectedExistingSemanticSha256: expect.stringMatching(/^[0-9A-F]{64}$/),
                    template: kind,
                    scope: {kind: 'route', fulcrumNumbers: [1]},
                },
            }),
        ])
    },
)

test.each(['fulcrum', 'direction'] as const)(
    'заменяет занятую ветку %s только после сохранения и оставляет соседнюю',
    async (scope) => {
        const success = vi.spyOn(toast, 'success')
        const source = saved.items[0]!
        const sibling = {
            ...source,
            id: 92,
            sortOrder: 1,
            measurementConfig: {special: {...source.measurementConfig.special, fulcrumNo: 2}},
        }
        const writes = open(false, false, {items: [source, sibling]}, undefined, {}, undefined, {
            kind: 'special',
        })
        const user = userEvent.setup()
        if (scope === 'direction') {
            fireEvent.contextMenu(await screen.findByRole('button', {name: 'Опора 1'}))
            await user.click(
                await screen.findByRole('menuitem', {name: 'Добавить маршрут направления'}),
            )
            const selection = within(
                await screen.findByRole('dialog', {name: 'Добавить направление'}),
            )
            await user.click(selection.getByRole('combobox', {name: 'Направление'}))
            await user.click(await screen.findByRole('option', {name: 'Вертикальное'}))
            await user.click(selection.getByRole('button', {name: 'Добавить'}))
        } else {
            await user.click(await screen.findByRole('button', {name: 'Добавить опору'}))
            const selection = within(await screen.findByRole('dialog', {name: 'Добавить опору'}))
            await user.click(selection.getByRole('button', {name: 'Добавить'}))
        }
        const dialog = within(
            await screen.findByRole('dialog', {name: /на опоре 1 есть маршрут.*заменить/i}),
        )
        await user.click(dialog.getByRole('button', {name: 'Заменить'}))
        expect(writes).toHaveLength(0)
        const actions = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
        await user.click(actions.getByRole('button', {name: 'Сохранить'}))
        await waitFor(() => expect(success).toHaveBeenCalledWith('Изменение маршрута сохранено.'))
        expect(await screen.findByRole('button', {name: 'Опора 2'})).toBeVisible()
        expect(writes).toEqual([
            expect.objectContaining({
                measureRoute: expect.objectContaining({
                    id: 8,
                    deviceExtension: {
                        ...saved.deviceExtension,
                        standardReplacementContractVersion: 1,
                    },
                    items: [
                        {
                            id: sibling.id,
                            enabled: sibling.enabled,
                            sortOrder: sibling.sortOrder,
                            measurementConfig: sibling.measurementConfig,
                        },
                    ],
                }),
                std3300SemanticRouteStandardReplace: expect.objectContaining({
                    template: 'special',
                    scope: {
                        kind: scope,
                        fulcrumNo: 1,
                        ...(scope === 'direction' ? {direction: 'Vert'} : {}),
                    },
                }),
            }),
        ])
    },
)

async function confirmStandard(user: ReturnType<typeof userEvent.setup>) {
    const standard = await screen.findByRole('button', {name: 'Стандартный маршрут'})
    await waitFor(() => expect(standard).toBeEnabled())
    await user.click(standard)
    const dialog = within(await screen.findByRole('dialog', {name: /маршрут СТД-3300.*заменить/i}))
    await user.click(dialog.getByRole('button', {name: 'Применить'}))
}

test('отклонённая по версии замена стандарта оставляет прежний состав', async () => {
    const error = vi.spyOn(toast, 'error')
    const writes = open(false, false, {}, {write: 1, kind: 'standard-stale'}, {}, undefined, {
        kind: 'special',
    })
    await confirmStandard(userEvent.setup())
    await waitFor(() =>
        expect(error).toHaveBeenCalledWith(expect.stringMatching(/версия маршрута изменилась/i)),
    )
    expect(screen.queryByRole('button', {name: 'Осевое'})).not.toBeInTheDocument()
    expect(writes).toHaveLength(1)
})

test('проверяет неизвестный результат замены стандарта чтением без повторной записи', async () => {
    const success = vi.spyOn(toast, 'success')
    const writes = open(false, false, {}, {write: 1, kind: 'unconfirmed'}, {}, undefined, {
        kind: 'special',
    })
    const user = userEvent.setup()
    await confirmStandard(user)
    await user.click(await screen.findByRole('button', {name: 'Проверить сохранение'}))
    await waitFor(() => expect(success).toHaveBeenCalledWith('Изменение маршрута сохранено.'))
    expect(await screen.findByRole('button', {name: 'Осевое'})).toBeVisible()
    expect(writes).toHaveLength(1)
})

test('после пропавшей записи стандарта СТД-3300 сверка возвращает прежний состав', async () => {
    const error = vi.spyOn(toast, 'error')
    const writes = open(false, false, {}, {write: 1, kind: 'standard-dropped'}, {}, undefined, {
        kind: 'special',
    })
    const user = userEvent.setup()
    await confirmStandard(user)
    await user.click(await screen.findByRole('button', {name: 'Проверить сохранение'}))
    await waitFor(() =>
        expect(error).toHaveBeenCalledWith(
            'В базе другой состав. Замена маршрута не подтверждена.',
        ),
    )
    expect(screen.queryByRole('button', {name: 'Проверить сохранение'})).toBeNull()
    expect(screen.queryByRole('button', {name: 'Осевое'})).not.toBeInTheDocument()
    expect(writes).toHaveLength(1)
})

test('панель действий СТД-3300 находится в левой колонке над деревом опор', async () => {
    open()
    const toolbar = await screen.findByRole('toolbar', {name: 'Действия с функциями СТД-3300'})
    const tree = screen.getByRole('navigation', {name: 'Функции маршрута'})
    expect(toolbar.parentElement).toContainElement(tree)
    expect(toolbar.compareDocumentPosition(tree) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const buttons = within(toolbar).getAllByRole('button')
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
        'Добавить опору',
        'Добавить функцию измерения',
        'Удалить функцию',
        'Загрузить маршрут из рабочей базы',
        'Загрузить маршрут из эталона',
        'Привести маршрут к выбранному прибору',
    ])
})

test('параметры доступны сразу и изменения можно отменить', async () => {
    open()
    const user = userEvent.setup()
    expect(await screen.findByRole('combobox', {name: 'Вход датчика:'})).toBeEnabled()
    expect(screen.queryByRole('button', {name: 'Редактировать функцию'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('combobox', {name: 'Вход датчика:'}))
    await user.click(screen.getByRole('option', {name: 'м/с2'}))
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
    expect(screen.getByText('Есть несохранённые изменения')).toBeVisible()
    expect(screen.getByText('Есть несохранённые изменения')).toHaveClass('text-right')
    expect(
        screen.getByText('Есть несохранённые изменения').querySelector('svg'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
    expect(screen.queryByText('Есть несохранённые изменения')).not.toBeInTheDocument()
})

test.each([false, true])(
    'показывает имя нового типа до ответа и при ошибке предпросмотра, наличие снимка: %s',
    async (native) => {
        let rejectPreview!: (error: Error) => void
        const preview = new Promise<void>((_, reject) => {
            rejectPreview = reject
        })
        const error = vi.spyOn(toast, 'error')
        const item = saved.items[0]!
        open(
            native,
            false,
            {
                items: [
                    {
                        ...item,
                        measurementConfig: {
                            special: {
                                ...item.measurementConfig.special,
                                displayName: 'Разгон насоса',
                            },
                        },
                    },
                ],
            },
            undefined,
            {},
            () => preview,
        )
        const user = userEvent.setup()
        const name = () => screen.getByRole('textbox', {name: 'Имя в маршруте'})
        expect(await screen.findByRole('textbox', {name: 'Имя в маршруте'})).toHaveValue(
            'Разгон насоса',
        )
        await user.click(screen.getByRole('combobox', {name: 'Тип данных:'}))
        await user.click(await screen.findByRole('option', {name: 'ПАРАМЕТР'}))
        expect(name()).toHaveValue('СкRMS_Си_мм/с')
        expect(screen.getByRole('button', {name: 'СкRMS_Си_мм/с · №91'})).toBeVisible()
        expect(name()).toBeDisabled()
        rejectPreview(new Error('Не удалось прочитать предпросмотр.'))
        await waitFor(() =>
            expect(error).toHaveBeenCalledWith('Не удалось прочитать предпросмотр.'),
        )
        expect(name()).toHaveValue('СкRMS_Си_мм/с')
        expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
        await user.click(screen.getByRole('button', {name: 'Отменить изменения'}))
        expect(name()).toHaveValue('Разгон насоса')
        expect(screen.getByRole('button', {name: 'Разгон насоса · №91'})).toBeVisible()
    },
)

test('сохраняет ручное имя функции СТД-3300 и сбрасывает его при смене типа', async () => {
    const success = vi.spyOn(toast, 'success')
    const writes = open()
    const user = userEvent.setup()
    const name = await screen.findByRole('textbox', {name: 'Имя в маршруте'})
    expect(name).toHaveValue('Си2000п')
    expect(screen.getByRole('textbox', {name: 'Имя в анализаторе'})).toHaveValue('Опора№1:v')
    await user.clear(name)
    await user.type(name, 'Разгон насоса')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(writes[0]).toMatchObject({
            measureRoute: {items: [{measurementConfig: {special: {displayName: 'Разгон насоса'}}}]},
        }),
    )
    expect(await screen.findByRole('button', {name: 'Разгон насоса · №91'})).toBeVisible()
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    await user.click(screen.getByRole('combobox', {name: 'Тип данных:'}))
    await user.click(await screen.findByRole('option', {name: 'ПАРАМЕТР'}))
    await waitFor(() =>
        expect(screen.getByRole('textbox', {name: 'Имя в маршруте'})).toHaveValue('СкRMS_Си_мм/с'),
    )
    const scalarName = screen.getByRole('textbox', {name: 'Имя в маршруте'})
    await waitFor(() => expect(scalarName).toBeEnabled())
    await user.clear(scalarName)
    await user.type(scalarName, 'Замер частоты')
    await user.click(screen.getByRole('combobox', {name: 'Режим снятия:'}))
    await user.click(await screen.findByRole('option', {name: 'Частота (вращения)'}))
    await waitFor(() =>
        expect(screen.getByRole('textbox', {name: 'Имя в маршруте'})).toHaveValue('Замер частоты'),
    )
    const save = screen.getByRole('button', {name: 'Сохранить'})
    await waitFor(() => expect(save).toBeEnabled())
    await user.click(save)
    await waitFor(() =>
        expect(writes[1]).toMatchObject({
            itemId: 91,
            targetKind: 'Scalar',
            targetMode: 'Frequency',
        }),
    )
    await waitFor(() =>
        expect(writes[2]).toMatchObject({
            measureRoute: {items: [{measurementConfig: {special: {displayName: 'Замер частоты'}}}]},
        }),
    )
    await waitFor(() => expect(success).toHaveBeenCalledWith('Тип данных и параметры сохранены.'))
    expect(screen.getByRole('textbox', {name: 'Имя в маршруте'})).toHaveValue('Замер частоты')
    expect(screen.getByRole('textbox', {name: 'Имя в анализаторе'})).toHaveValue('Опора№1:v')
})

test('копирует опору и вставляет её в другую опору через контекстное меню СТД-3300', async () => {
    const writes = open()
    const user = userEvent.setup()
    const point = await screen.findByRole('button', {name: 'Опора 1'})
    fireEvent.contextMenu(point)
    await user.click(await screen.findByRole('menuitem', {name: 'Копировать маршрут опоры'}))
    fireEvent.contextMenu(screen.getByRole('navigation', {name: 'Функции маршрута'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Вставить маршрут опоры'}))
    const input = within(
        screen.getByRole('dialog', {name: 'Выберите цель вставки'}),
    ).getByLabelText('Номер опоры')
    await user.clear(input)
    await user.type(input, '2')
    await user.click(screen.getByRole('button', {name: 'Продолжить'}))
    expect(writes).toHaveLength(0)
    await user.click(await screen.findByRole('button', {name: 'Вставить и сохранить'}))
    expect(await screen.findByRole('button', {name: 'Опора 2'})).toBeVisible()
    expect(writes).toEqual([
        expect.objectContaining({
            std3300SemanticRouteTreePaste: expect.objectContaining({
                scope: 'fulcrum',
                targetFulcrumNo: 2,
                collisionAction: 'append',
            }),
        }),
    ])
}, 15000)

test('подтверждает замену занятой опоры после копирования СТД-3300', async () => {
    const writes = open()
    const user = userEvent.setup()
    fireEvent.contextMenu(await screen.findByRole('button', {name: 'Опора 1'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Копировать маршрут опоры'}))
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Вставить маршрут опоры'}))
    expect(await screen.findByRole('dialog', {name: 'В группе уже есть функции'})).toBeVisible()
    expect(writes).toHaveLength(0)
    await user.click(screen.getByRole('button', {name: 'Заменить группу'}))
    expect(writes).toHaveLength(0)
    await user.click(screen.getByRole('button', {name: 'Вставить и сохранить'}))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(writes).toEqual([
        expect.objectContaining({
            std3300SemanticRouteTreePaste: expect.objectContaining({
                collisionAction: 'replace',
                targetFulcrumNo: 1,
            }),
        }),
    ])
}, 15000)

test('подтверждает удаление последней функции СТД-3300 и перечитывает список маршрутов', async () => {
    const writes = open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Удалить функцию'}))
    expect(
        await screen.findByText('Это последняя функция. Вместе с ней будет удалён маршрут.'),
    ).toBeVisible()
    expect(writes).toHaveLength(0)
    await user.click(screen.getByRole('button', {name: 'Удалить маршрут'}))
    await waitFor(() => {
        expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull()
    })
    expect(writes).toEqual([
        expect.objectContaining({
            routeContractVersion: 5,
            measureRoute: expect.objectContaining({id: 8, items: []}),
            std3300SemanticRouteMutation: expect.objectContaining({action: 'clear'}),
        }),
    ])
})

test('удаляет отдельную функцию СТД-3300 без дополнительного подтверждения', async () => {
    const other = {
        ...saved.items[0]!,
        id: 92,
        tagAddr: '92',
        measurementConfig: {
            special: {...saved.items[0]!.measurementConfig.special, direction: 'Horz'},
        },
    }
    const writes = open(false, false, {items: [saved.items[0], other]})
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Удалить функцию'}))
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(screen.queryByRole('dialog', {name: 'Изменение маршрута'})).not.toBeInTheDocument()
    expect(writes[0]).toMatchObject({
        std3300SemanticRouteMutation: {action: 'delete-item', targetItemId: 91},
    })
})

test.each([
    ['Вертикальное', 'направления', 'delete-direction'],
    ['Опора 1', 'опоры', 'delete-fulcrum'],
])(
    'удаляет обычную ветку СТД-3300 %s без дополнительного подтверждения',
    async (row, group, action) => {
        const other = {
            ...saved.items[0]!,
            id: 92,
            tagAddr: '92',
            measurementConfig: {
                special: {
                    ...saved.items[0]!.measurementConfig.special,
                    fulcrumNo: 2,
                    direction: 'Horz',
                },
            },
        }
        const writes = open(false, false, {items: [saved.items[0], other]})
        const user = userEvent.setup()
        fireEvent.contextMenu(await screen.findByRole('button', {name: row}))
        await user.click(await screen.findByRole('menuitem', {name: `Удалить маршрут ${group}`}))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        await waitFor(() => expect(writes).toHaveLength(1))
        expect(writes[0]).toMatchObject({
            std3300SemanticRouteMutation: {action, targetFulcrumNo: 1},
            measureRoute: {items: [expect.objectContaining({id: 92})]},
        })
    },
)

test.each([
    ['Вертикальное', 'направления', 'Будет удалено направление «Вертикальное» опоры №1.'],
    ['Опора 1', 'опоры', 'Будет удалена опора №1.'],
])(
    'предупреждает об удалении всего СТД-3300 для последней ветки %s',
    async (row, group, description) => {
        differentAnalyzer = 'STD3300'
        const writes = open()
        const user = userEvent.setup()
        fireEvent.contextMenu(await screen.findByRole('button', {name: row}))
        await user.click(await screen.findByRole('menuitem', {name: `Удалить маршрут ${group}`}))
        const dialog = await screen.findByRole('dialog', {name: `Удалить маршрут ${group}?`})
        expect(dialog).toHaveAccessibleDescription(
            `${description} Вместе с веткой будет удалён весь маршрут.`,
        )
        expect(within(dialog).getByRole('button', {name: 'Удалить маршрут'})).toBeEnabled()
        expect(writes).toHaveLength(0)
        await user.click(within(dialog).getByRole('button', {name: 'Отмена'}))
        expect(writes).toHaveLength(0)
    },
)

test('удаляет весь маршрут СТД-3300 из меню опоры только после подтверждения', async () => {
    differentAnalyzer = 'STD3300'
    const writes = open()
    const user = userEvent.setup()
    const point = await screen.findByRole('button', {name: 'Опора 1'})

    fireEvent.contextMenu(point)
    expect(await screen.findByRole('menuitem', {name: 'Удалить маршрут опоры'})).toBeVisible()
    await user.click(screen.getByRole('menuitem', {name: 'Удалить весь маршрут'}))
    let dialog = await screen.findByRole('dialog', {name: 'Удаление маршрута'})
    expect(within(dialog).getByText(/Обход/)).toBeVisible()
    expect(within(dialog).getByText(/Функции: 1/)).toBeVisible()
    expect(within(dialog).getByText(/Привязки: 1/)).toBeVisible()
    expect(writes).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', {name: 'Отмена'}))
    expect(writes).toHaveLength(0)

    fireEvent.contextMenu(point)
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
    dialog = await screen.findByRole('dialog', {name: 'Удаление маршрута'})
    await user.click(within(dialog).getByRole('button', {name: 'Удалить маршрут'}))
    await waitFor(() => {
        expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull()
    })
    expect(writes).toEqual([
        {
            uid: 12,
            measureRouteId: 8,
            expectedSourceSemanticSha256: deleteSourceSha,
            confirmation: 'DELETE_MEASURE_ROUTE',
        },
    ])
})

test('удаляет весь СТД-3300 после открытия маршрута при другом приборе', async () => {
    differentAnalyzer = 'STD500'
    const writes = open()
    const user = userEvent.setup()
    await screen.findByRole('dialog', {name: 'Маршрут создан для другого прибора'})
    await user.keyboard('{Escape}')
    await screen.findByRole('dialog', {name: 'Открытие маршрута'})
    await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
    expect(screen.queryByRole('button', {name: 'Редактировать функцию'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Удалить функцию'})).toBeEnabled()
    fireEvent.contextMenu(screen.getByRole('button', {name: /№91$/}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
    let dialog = await screen.findByRole('dialog', {name: 'Удаление маршрута'})
    expect(writes).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', {name: 'Отмена'}))
    expect(writes).toHaveLength(0)
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Вертикальное'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
    dialog = await screen.findByRole('dialog', {name: 'Удаление маршрута'})
    await user.click(within(dialog).getByRole('button', {name: 'Удалить маршрут'}))
    await waitFor(() => {
        expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull()
    })
    expect(writes).toEqual([
        {
            uid: 12,
            measureRouteId: 8,
            expectedSourceSemanticSha256: deleteSourceSha,
            confirmation: 'DELETE_MEASURE_ROUTE',
        },
    ])
})

test.each([18, 21, 22, 16] as const)(
    'удаляет сохранённый пустой маршрут прибора %s отдельной операцией D1',
    async (code) => {
        const writes = open(false, false, {
            targetDeviceTypeCode: code,
            deviceExtension: null,
            items: [],
        })
        const user = userEvent.setup()
        fireEvent.contextMenu(await screen.findByRole('navigation', {name: 'Функции маршрута'}))
        await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
        const dialog = within(await screen.findByRole('dialog', {name: 'Удаление маршрута'}))
        expect(dialog.getByText(/Функции: 0/)).toBeVisible()
        expect(dialog.getByText(/Привязки: 0/)).toBeVisible()
        expect(writes).toEqual([])

        await user.click(dialog.getByRole('button', {name: 'Удалить маршрут'}))
        await waitFor(() =>
            expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull(),
        )
        expect(writes).toEqual([
            {
                uid: 12,
                measureRouteId: 8,
                expectedSourceSemanticSha256: deleteSourceSha,
                confirmation: 'DELETE_MEASURE_ROUTE',
            },
        ])
        const calls = vi.spyOn(diezApi, 'request').mock.calls.map(([request]) => request)
        const applyIndex = calls.findIndex(
            ({method}) => method === apiMethods.applyDeleteMeasureRoute,
        )
        expect(calls.slice(applyIndex + 1)).toContainEqual({
            iface: apiIfaces.hub,
            method: apiMethods.getMeasureRoutes,
            data: {uid: 12, ids: [8]},
        })
    },
)

test('показывает диагностические ссылки и не предлагает запись D1', async () => {
    const writes = open(false, false, {}, undefined, {diagnosis: true})
    const user = userEvent.setup()
    fireEvent.contextMenu(await screen.findByRole('navigation', {name: 'Функции маршрута'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
    const dialog = within(await screen.findByRole('dialog', {name: 'Удаление маршрута'}))
    expect(dialog.getByText(/Диагностические маршруты: 127/)).toBeVisible()
    expect(dialog.getByText(/Диагностические функции: 91/)).toBeVisible()
    expect(dialog.queryByRole('button', {name: 'Удалить маршрут'})).not.toBeInTheDocument()
    expect(writes).toEqual([])
})

test('после тайм-аута D1 проверяет удаление только чтением', async () => {
    const writes = open(false, false, {}, undefined, {timeout: true})
    const user = userEvent.setup()
    fireEvent.contextMenu(await screen.findByRole('navigation', {name: 'Функции маршрута'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
    const dialog = within(await screen.findByRole('dialog', {name: 'Удаление маршрута'}))
    await user.click(dialog.getByRole('button', {name: 'Удалить маршрут'}))
    const verify = await screen.findByRole('button', {name: 'Проверить удаление'})
    expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8')
    expect(writes).toHaveLength(1)

    await user.click(verify)
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull(),
    )
    expect(writes).toHaveLength(1)
})

test('позднее чтение списка не восстанавливает удалённый маршрут', async () => {
    const writes = open()
    const user = userEvent.setup()
    const tree = await screen.findByRole('navigation', {name: 'Функции маршрута'})
    const request = vi.spyOn(diezApi, 'request')
    const handle = request.getMockImplementation()!
    let release!: () => void
    const snapshotResponse = new Promise<void>((resolve) => {
        release = resolve
    })
    let captured = false
    request.mockImplementation(async (args, parse, options) => {
        if (
            !captured &&
            args.iface === apiIfaces.diaes &&
            args.method === apiMethods.getMeasureRoutes
        ) {
            captured = true
            await snapshotResponse
            return parse([saved])
        }
        return handle(args, parse, options)
    })
    const listKey = queryKeys.routesEditor.list(12, false)
    let reading!: Promise<void>
    act(() => {
        reading = queryClient.refetchQueries({queryKey: listKey, exact: true})
    })
    expect(captured).toBe(true)

    fireEvent.contextMenu(tree)
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
    const dialog = within(await screen.findByRole('dialog', {name: 'Удаление маршрута'}))
    await user.click(dialog.getByRole('button', {name: 'Удалить маршрут'}))
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull(),
    )
    await act(async () => {
        release()
        await snapshotResponse
        await reading
    })
    expect(queryClient.getQueryData(listKey)).toEqual([])
    expect(writes).toHaveLength(1)
})

test('разрешает правку СТД-3300 после закрытия предупреждения через Escape', async () => {
    differentAnalyzer = 'STD500'
    const writes = open()
    const user = userEvent.setup()
    await screen.findByRole('dialog', {name: 'Маршрут создан для другого прибора'})
    await user.keyboard('{Escape}')
    await screen.findByRole('dialog', {name: 'Открытие маршрута'})
    await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
    const frequency = await screen.findByRole('combobox', {name: 'Верхняя частота диапазона:'})
    expect(frequency).toBeEnabled()
    await user.click(frequency)
    await user.click(await screen.findByRole('option', {name: '4.0 кГц'}))
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
    expect(writes).toHaveLength(0)
})

test('удаляет нативный СТД-3300 при другом приборе только через D1', async () => {
    differentAnalyzer = 'STD500'
    const writes = open(true)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Нет'}))
    await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
    fireEvent.contextMenu(screen.getByRole('navigation', {name: 'Функции маршрута'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
    const dialog = within(await screen.findByRole('dialog', {name: 'Удаление маршрута'}))
    expect(writes).toHaveLength(0)
    await user.click(dialog.getByRole('button', {name: 'Удалить маршрут'}))
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull(),
    )
    expect(writes).toEqual([
        {
            uid: 12,
            measureRouteId: 8,
            expectedSourceSemanticSha256: deleteSourceSha,
            confirmation: 'DELETE_MEASURE_ROUTE',
        },
    ])
})

test('показывает причину ограничения для маршрута с приборным снимком', async () => {
    const writes = open(true)
    expect(
        await screen.findByText(/Редактирование параметров СТД-3300 пока недоступно/),
    ).toBeVisible()
    expect(screen.queryByRole('button', {name: 'Редактировать функцию'})).not.toBeInTheDocument()
    expect(writes).toHaveLength(0)
})

test.each([
    ['STD500', 21],
    ['STD510', 22],
    ['FALCON', 16],
] as const)('удаляет непустой %s при другом приборе только через D1', async (family, code) => {
    differentAnalyzer = family === 'STD500' ? 'STD3300' : 'STD500'
    const writes = open(false, false, {
        targetDeviceTypeCode: code,
        deviceExtension: null,
        items: saved.items.map((item) => ({
            ...item,
            measurementConfig: {
                special: {...item.measurementConfig.special, deviceType: family},
            },
        })),
    })
    const user = userEvent.setup()
    await screen.findByRole('dialog', {name: 'Маршрут создан для другого прибора'})
    await user.click(
        screen.queryByRole('button', {name: 'Нет'}) ??
            screen.getByRole('button', {name: 'Продолжить'}),
    )
    await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Опора 1'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
    const dialog = within(await screen.findByRole('dialog', {name: 'Удаление маршрута'}))
    expect(writes).toHaveLength(0)
    await user.click(dialog.getByRole('button', {name: 'Удалить маршрут'}))
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull(),
    )
    expect(writes).toEqual([
        {
            uid: 12,
            measureRouteId: 8,
            expectedSourceSemanticSha256: deleteSourceSha,
            confirmation: 'DELETE_MEASURE_ROUTE',
        },
    ])
})

test('удаляет СТД-3300 без конфигурации при другом приборе через D1', async () => {
    differentAnalyzer = 'STD500'
    const writes = open(false, false, {deviceExtension: null})
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Нет'}))
    await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
    fireEvent.contextMenu(screen.getByRole('navigation', {name: 'Функции маршрута'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
    const dialog = within(await screen.findByRole('dialog', {name: 'Удаление маршрута'}))
    expect(writes).toHaveLength(0)
    await user.click(dialog.getByRole('button', {name: 'Удалить маршрут'}))
    await waitFor(() =>
        expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull(),
    )
    expect(writes).toEqual([
        {
            uid: 12,
            measureRouteId: 8,
            expectedSourceSemanticSha256: deleteSourceSha,
            confirmation: 'DELETE_MEASURE_ROUTE',
        },
    ])
})

test('сохраняет правку сигнала СТД-3300 из шапки без окна предпросмотра', async () => {
    const writes = open()
    const user = userEvent.setup()
    const frequency = await screen.findByRole('combobox', {name: 'Верхняя частота диапазона:'})
    expect(frequency).toBeEnabled()
    expect(screen.queryByLabelText('Номер опоры')).not.toBeInTheDocument()
    await user.click(frequency)
    await user.click(await screen.findByRole('option', {name: '4.0 кГц'}))
    expect(screen.queryByRole('button', {name: 'Предпросмотр изменений'})).not.toBeInTheDocument()
    expect(writes).toHaveLength(0)
    const toolbar = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
    await user.click(toolbar.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('combobox', {name: 'Вход датчика:'})).toBeEnabled())
    expect(frequency).toHaveTextContent('4.0 кГц')
    expect(writes).toEqual([
        expect.objectContaining({
            routeContractVersion: 5,
            measureRoute: expect.objectContaining({
                id: 8,
                items: [
                    expect.objectContaining({
                        id: 91,
                        measurementConfig: {
                            special: {
                                ...saved.items[0]!.measurementConfig.special,
                                upperFreq: 4000,
                            },
                        },
                    }),
                ],
            }),
            std3300SemanticRouteMutation: expect.objectContaining({
                action: 'edit-item',
                targetItemId: 91,
            }),
        }),
    ])
}, 15_000)

test('сохраняет коррекцию чужой функции в редакторе СТД-3300 по типу заголовка', async () => {
    differentAnalyzer = 'STD3300'
    const writes = open(false, true)
    const user = userEvent.setup()
    const mismatchDialog = await screen.findByRole('dialog', {
        name: 'Маршрут создан для другого прибора',
    })
    await user.click(
        within(mismatchDialog).queryByRole('button', {name: 'Нет'}) ??
            within(mismatchDialog).getByRole('button', {name: 'Продолжить'}),
    )
    await user.click(await screen.findByRole('button', {name: 'Открыть маршрут'}))
    await user.click(
        await screen.findByRole('button', {name: 'Привести маршрут к выбранному прибору'}),
    )
    expect(await screen.findByRole('dialog', {name: 'Привести маршрут к СТД-3300'})).toBeVisible()
    expect(writes).toHaveLength(0)
    await user.click(screen.getByRole('button', {name: 'Применить коррекцию'}))
    await waitFor(() =>
        expect(
            screen.queryByRole('dialog', {name: 'Привести маршрут к СТД-3300'}),
        ).not.toBeInTheDocument(),
    )
    await user.click(await screen.findByRole('button', {name: /№91/}))
    await waitFor(() => expect(screen.getByRole('combobox', {name: 'Вход датчика:'})).toBeEnabled())
    expect(writes).toEqual([
        expect.objectContaining({
            std3300SemanticRouteDeviceTypeCorrection: expect.objectContaining({
                deviceTypeConfirmed: true,
            }),
        }),
    ])
    expect(screen.getByRole('form', {name: 'Параметры функции СТД-3300'})).toBeVisible()
})

test('не предлагает приводить уже соответствующие функции к выбранному прибору', async () => {
    differentAnalyzer = 'STD3300'
    const writes = open()
    const button = await screen.findByRole('button', {
        name: 'Привести маршрут к выбранному прибору',
    })
    expect(button).toBeDisabled()
    expect(writes).toHaveLength(0)
})

const twoFunctions = [
    saved.items[0]!,
    {
        ...saved.items[0]!,
        id: 92,
        tagAddr: '92',
        sortOrder: 1,
        measurementConfig: {
            special: {...saved.items[0]!.measurementConfig.special, upperFreq: 16000},
        },
    },
]

async function changeFrequency(user: ReturnType<typeof userEvent.setup>, value: string) {
    await user.click(
        await screen.findByRole('combobox', {name: 'Верхняя частота диапазона:'}, {timeout: 5000}),
    )
    await user.click(
        await screen.findByRole('option', {name: `${(Number(value) / 1000).toFixed(1)} кГц`}),
    )
}

test('сохраняет черновик функции при переходе между направлениями одной опоры', async () => {
    const other = {
        ...twoFunctions[1]!,
        measurementConfig: {
            special: {...twoFunctions[1]!.measurementConfig.special, direction: 'Horz'},
        },
    }
    const writes = open(false, false, {items: [twoFunctions[0], other]})
    const user = userEvent.setup()
    await changeFrequency(user, '4000')
    await user.click(screen.getByRole('button', {name: 'Горизонтальное'}))
    expect(
        screen.queryByRole('dialog', {name: 'Есть несохранённые изменения'}),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Вертикальное'}))
    await user.click(screen.getByRole('button', {name: /Си2000п/}))
    expect(screen.getByRole('combobox', {name: 'Верхняя частота диапазона:'})).toHaveTextContent(
        '4.0 кГц',
    )
    expect(writes).toHaveLength(0)
})

test.each([
    {action: 'Сохранить', expectedTargets: [91, 92], first: '4000', second: '8000'},
    {action: 'Отменить изменения', expectedTargets: [], first: '2000', second: '16000'},
])(
    'держит правки двух функций при переходе между ними, затем «$action» из шапки',
    async ({action, expectedTargets, first, second}) => {
        const writes = open(false, false, {items: twoFunctions})
        const user = userEvent.setup()
        await changeFrequency(user, '4000')
        await user.click(screen.getByRole('button', {name: /Си16000п/}))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        await changeFrequency(user, '8000')
        await user.click(screen.getByRole('button', {name: /Си2000п/}))
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        expect(
            screen.getByRole('combobox', {name: 'Верхняя частота диапазона:'}),
        ).toHaveTextContent('4.0 кГц')
        expect(writes).toEqual([])
        const actions = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
        await user.click(actions.getByRole('button', {name: action}))
        await waitFor(() => expect(actions.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
        expect(writes).toEqual(
            expectedTargets.map((targetItemId) =>
                expect.objectContaining({
                    std3300SemanticRouteMutation: expect.objectContaining({
                        action: 'edit-item',
                        targetItemId,
                    }),
                }),
            ),
        )
        expect(
            screen.getByRole('combobox', {name: 'Верхняя частота диапазона:'}),
        ).toHaveTextContent(`${(Number(first) / 1000).toFixed(1)} кГц`)
        await user.click(await screen.findByRole('button', {name: new RegExp(`Си${second}п`)}))
        expect(
            screen.getByRole('combobox', {name: 'Верхняя частота диапазона:'}),
        ).toHaveTextContent(`${(Number(second) / 1000).toFixed(1)} кГц`)
    },
    15000,
)

test('после сбоя сохраняет оставшийся черновик без повтора записанной функции', async () => {
    const writes = open(false, false, {items: twoFunctions}, {write: 2, kind: 'reject'})
    const notify = vi.spyOn(toast, 'error')
    const user = userEvent.setup()
    await changeFrequency(user, '4000')
    await user.click(screen.getByRole('button', {name: /Си16000п/}))
    await changeFrequency(user, '8000')
    const actions = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
    const save = actions.getByRole('button', {name: 'Сохранить'})
    await user.click(save)
    await waitFor(() =>
        expect(notify).toHaveBeenCalledWith(
            expect.stringContaining('Подтверждено сохранение 1 из 2 функций'),
        ),
    )
    expect(save).toBeEnabled()
    expect(screen.getByRole('button', {name: /Си4000п/})).toBeVisible()
    expect(screen.getByRole('combobox', {name: 'Верхняя частота диапазона:'})).toHaveTextContent(
        '8.0 кГц',
    )
    await user.click(save)
    await waitFor(() => expect(screen.getByRole('button', {name: /Си8000п/})).toBeVisible())
    expect(writes).toEqual(
        [91, 92, 92].map((targetItemId) =>
            expect.objectContaining({
                std3300SemanticRouteMutation: expect.objectContaining({
                    action: 'edit-item',
                    targetItemId,
                }),
            }),
        ),
    )
}, 15000)

test('при неопределённом исходе второй записи сверяет черновик чтением без повтора', async () => {
    const writes = open(false, false, {items: twoFunctions}, {write: 2, kind: 'unconfirmed'})
    const user = userEvent.setup()
    await changeFrequency(user, '4000')
    await user.click(screen.getByRole('button', {name: /Си16000п/}))
    await changeFrequency(user, '8000')
    const actions = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
    const save = actions.getByRole('button', {name: 'Сохранить'})
    await user.click(save)
    const verify = await screen.findByRole('button', {name: 'Проверить сохранение'})
    expect(save).toBeDisabled()
    expect(writes).toHaveLength(2)
    await user.click(verify)
    expect(await screen.findByRole('button', {name: /Си8000п/})).toBeVisible()
    expect(save).toBeDisabled()
    expect(actions.getByRole('button', {name: 'Отменить изменения'})).toBeDisabled()
    expect(writes).toHaveLength(2)
}, 15000)

test('позволяет отменить ввод штатной опоры без записи', async () => {
    const writes = open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Добавить опору'}))
    const select = await screen.findByRole('dialog', {name: 'Добавить опору'})
    const number = within(select).getByRole('spinbutton', {name: 'Номер опоры'})
    await user.clear(number)
    await user.type(number, '77')
    await user.click(within(select).getByRole('button', {name: 'Отмена'}))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(writes).toHaveLength(0)
})

test('занятая опора показывает ограничение API без промежуточной записи', async () => {
    const writes = open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Добавить опору'}))
    await user.click(
        within(await screen.findByRole('dialog', {name: 'Добавить опору'})).getByRole('button', {
            name: 'Добавить',
        }),
    )
    expect(await screen.findByText(/Замена штатного набора/)).toBeVisible()
    expect(writes).toHaveLength(0)
})

test('добавляет штатную опору после ввода номера и сохраняет соседнюю функцию', async () => {
    const writes = open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Добавить опору'}))
    const dialog = await screen.findByRole('dialog', {name: 'Добавить опору'})
    const number = within(dialog).getByRole('spinbutton', {name: 'Номер опоры'})
    await user.clear(number)
    await user.type(number, '77')
    await user.click(within(dialog).getByRole('button', {name: 'Добавить'}))
    expect(screen.queryByRole('dialog', {name: 'Изменение маршрута'})).not.toBeInTheDocument()
    expect(await screen.findByRole('button', {name: 'Опора 77'})).toBeVisible()
    expect(writes).toEqual([
        expect.objectContaining({
            routeContractVersion: 5,
            measureRoute: expect.objectContaining({
                deviceExtension: saved.deviceExtension,
                items: [
                    expect.objectContaining({
                        id: 91,
                        measurementConfig: saved.items[0]!.measurementConfig,
                    }),
                    ...['Horz', 'Vert', 'Axial'].map((direction, index) =>
                        expect.objectContaining({
                            id: -index - 1,
                            measurementConfig: {
                                special: {
                                    ...saved.items[0]!.measurementConfig.special,
                                    fulcrumNo: 77,
                                    direction,
                                },
                            },
                        }),
                    ),
                ],
            }),
        }),
    ])
    expect(writes[0]).not.toHaveProperty('std3300RouteSynthesis')
})

test('СТД-3300 открывает добавление направления и функции из правой панели', async () => {
    const writes = open()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Опора 1'}))
    await user.click(screen.getByRole('button', {name: 'Добавить направление'}))
    const dialog = within(await screen.findByRole('dialog', {name: 'Добавить направление'}))
    await user.click(dialog.getByRole('button', {name: 'Отмена'}))
    await user.click(screen.getByRole('button', {name: 'Вертикальное'}))
    await user.click(screen.getByText('Добавить функцию измерения'))
    const form = within(await screen.findByRole('form', {name: 'Добавить функцию СТД-3300'}))
    expect(form.getByRole('spinbutton', {name: 'Номер опоры'})).toHaveValue(1)
    expect(form.getByRole('combobox', {name: 'Направление'})).toHaveTextContent('Вертикальное')
    expect(screen.getByRole('button', {name: 'Добавить'})).toBeEnabled()
    expect(writes).toHaveLength(0)
})

test('сохраняет одиночную функцию по кнопке в шапке и выбирает её после проверки', async () => {
    const writes = open()
    const user = userEvent.setup()
    fireEvent.contextMenu(await screen.findByRole('button', {name: 'Вертикальное'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Добавить функцию измерения'}))
    await changeFrequency(user, '4000')
    const header = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
    await user.click(header.getByRole('button', {name: 'Добавить'}))

    expect(screen.queryByRole('dialog', {name: 'Изменение маршрута'})).not.toBeInTheDocument()
    expect(await screen.findByRole('button', {name: 'Си4000п · №101'})).toBeVisible()
    expect(new URLSearchParams(router.state.location.search).get('function')).toBe('101')
    expect(writes).toHaveLength(1)
    expect(writes[0]).toMatchObject({
        measureRoute: {
            items: [
                {id: 91, measurementConfig: saved.items[0]!.measurementConfig},
                {id: -1, measurementConfig: {special: {upperFreq: 4000}}},
            ],
        },
    })
})

test('сохраняет незавершённую новую функцию СТД-3300 при переходе к другому направлению', async () => {
    const other = {
        ...twoFunctions[1]!,
        measurementConfig: {
            special: {...twoFunctions[1]!.measurementConfig.special, direction: 'Horz'},
        },
    }
    const writes = open(false, false, {items: [twoFunctions[0], other]})
    const user = userEvent.setup()
    fireEvent.contextMenu(await screen.findByRole('button', {name: 'Вертикальное'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Добавить функцию измерения'}))
    await changeFrequency(user, '4000')
    await user.click(screen.getByRole('button', {name: 'Горизонтальное'}))
    expect(
        screen.queryByRole('dialog', {name: 'Есть несохранённые изменения'}),
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('form', {name: 'Добавить функцию СТД-3300'})).not.toBeInTheDocument()
    expect(screen.getByText('Добавить функцию измерения', {selector: 'button'})).toBeDisabled()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await act(() => router.navigate('/data-import'))
    const warning = await screen.findByRole('dialog', {name: 'Есть несохранённые изменения'})
    await user.click(within(warning).getByRole('button', {name: 'Остаться'}))
    await user.click(screen.getByRole('button', {name: 'Вертикальное'}))
    expect(screen.getByRole('button', {name: 'Добавить'})).toBeEnabled()
    expect(
        within(screen.getByRole('form', {name: 'Добавить функцию СТД-3300'})).getByRole(
            'combobox',
            {name: 'Верхняя частота диапазона:'},
        ),
    ).toHaveTextContent('4.0 кГц')
    expect(writes).toHaveLength(0)
})

test('проверяет одиночное добавление после пропавшего ответа без повторной записи', async () => {
    const writes = open(false, false, {}, {write: 1, kind: 'unconfirmed'})
    const user = userEvent.setup()
    fireEvent.contextMenu(await screen.findByRole('button', {name: 'Вертикальное'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Добавить функцию измерения'}))
    await changeFrequency(user, '4000')
    const header = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
    await user.click(header.getByRole('button', {name: 'Добавить'}))

    await user.click(await screen.findByRole('button', {name: 'Проверить сохранение'}))
    expect(await screen.findByRole('button', {name: 'Си4000п · №101'})).toBeVisible()
    expect(writes).toHaveLength(1)
})

test.each([
    {choice: 'Добавить дубликат', action: 'allow-duplicate', replaceItemId: null},
    {choice: 'Заменить', action: 'replace', replaceItemId: 91},
])(
    'сохраняет одиночную функцию после выбора «$choice»',
    async ({choice, action, replaceItemId}) => {
        const writes = open()
        const user = userEvent.setup()
        fireEvent.contextMenu(await screen.findByRole('button', {name: 'Вертикальное'}))
        await user.click(await screen.findByRole('menuitem', {name: 'Добавить функцию измерения'}))
        const form = await screen.findByRole('form', {name: 'Добавить функцию СТД-3300'})
        expect(
            within(form).getByRole('combobox', {name: 'Верхняя частота диапазона:'}),
        ).toHaveTextContent('2')
        expect(within(form).getByRole('spinbutton', {name: 'Номер опоры'})).toHaveValue(1)
        expect(within(form).getByRole('combobox', {name: 'Направление'})).toHaveTextContent(
            'Вертикальное',
        )
        const header = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
        await user.click(header.getByRole('button', {name: 'Добавить'}))
        const dialog = await screen.findByRole('dialog', {name: 'Такая функция уже существует'})
        expect(writes).toHaveLength(0)
        await user.click(within(dialog).getByRole('button', {name: choice}))

        expect(screen.queryByRole('dialog', {name: 'Изменение маршрута'})).not.toBeInTheDocument()
        expect(await screen.findByRole('button', {name: 'Си2000п · №101'})).toBeVisible()
        expect(writes).toHaveLength(1)
        expect(writes[0]).toMatchObject({
            std3300SemanticDuplicateResolution: {action, replaceItemId},
        })
    },
)

test('добавляет штатное направление после выбора без второго окна', async () => {
    const writes = open()
    const user = userEvent.setup()
    fireEvent.contextMenu(await screen.findByRole('button', {name: 'Опора 1'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Добавить маршрут направления'}))
    const selection = await screen.findByRole('dialog', {name: 'Добавить направление'})
    await user.click(within(selection).getByRole('combobox', {name: 'Направление'}))
    await user.click(await screen.findByRole('option', {name: 'Осевое'}))
    await user.click(within(selection).getByRole('button', {name: 'Добавить'}))
    expect(screen.queryByRole('dialog', {name: 'Изменение маршрута'})).not.toBeInTheDocument()
    expect(await screen.findByRole('button', {name: 'Осевое'})).toBeVisible()
    expect(writes).toEqual([
        expect.objectContaining({
            measureRoute: expect.objectContaining({
                items: [
                    expect.objectContaining({
                        id: 91,
                        measurementConfig: saved.items[0]!.measurementConfig,
                    }),
                    expect.objectContaining({
                        id: -1,
                        measurementConfig: {
                            special: {
                                ...saved.items[0]!.measurementConfig.special,
                                direction: 'Axial',
                            },
                        },
                    }),
                ],
            }),
        }),
    ])
})

test.each([false, true])(
    'удаляет связанный маршрут с сохранением истории; тайм-аут: %s',
    async (timeout) => {
        const warning = vi.spyOn(toast, 'warning')
        const diagnostic = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const writes = open(false, false, {}, undefined, {soft: true, timeout})
        const user = userEvent.setup()
        fireEvent.contextMenu(await screen.findByRole('navigation', {name: 'Функции маршрута'}))
        await user.click(await screen.findByRole('menuitem', {name: 'Удалить весь маршрут'}))
        const dialog = within(await screen.findByRole('dialog', {name: 'Удаление маршрута'}))
        expect(
            dialog.getByText(/функции, привязки и диагностические связи сохранятся/),
        ).toBeVisible()
        expect(dialog.getByText(/Диагностические маршруты: 127/)).toBeVisible()
        await user.click(dialog.getByRole('button', {name: 'Удалить маршрут'}))
        let historyWarningVisible = false
        if (timeout) {
            const verify = await screen.findByRole('button', {name: 'Проверить удаление'})
            historyWarningVisible = !!screen.queryByText(
                /Результат удаления подтверждён не полностью/i,
            )
            await user.click(verify)
        }
        expect(historyWarningVisible).toBe(timeout)
        expect(
            diagnostic.mock.calls.some(
                ([message]) =>
                    typeof message === 'string' &&
                    message.includes('связей не подтверждена после удаления D1'),
            ),
        ).toBe(timeout)
        await waitFor(() =>
            expect(new URLSearchParams(router.state.location.search).get('route')).toBeNull(),
        )
        expect(writes).toHaveLength(1)
        expect(
            warning.mock.calls.some(
                ([message]) =>
                    typeof message === 'string' &&
                    /Результат удаления подтверждён не полностью/i.test(message),
            ),
        ).toBe(timeout)
    },
)

test('после неизвестного удаления V5 сообщает, что история не подтверждена', async () => {
    const warning = vi.spyOn(toast, 'warning')
    const writes = open(false, false, {}, {write: 1, kind: 'unconfirmed'})
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Удалить функцию'}))
    await user.click(await screen.findByRole('button', {name: 'Удалить маршрут'}))
    await user.click(await screen.findByRole('button', {name: 'Проверить сохранение'}))
    await waitFor(() =>
        expect(warning).toHaveBeenCalledWith(
            expect.stringMatching(/Результат удаления подтверждён не полностью/i),
        ),
    )
    expect(writes).toHaveLength(1)
})
