import {render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {apiIfaces, apiMethods, diezApi, queryClient} from '@/shared/api'

import type {Std3300Creation} from '../../../model/creation'
import type {JsonObject} from '../../../model/types'
import {unitWithNumbers} from '../../../Tests/fulcrum-fixture'

vi.mock('@/shared/api/unit-list', () => ({getUnitList: async () => [unit]}))
vi.mock('@/features/equipment-tree/api/equipment-repository', () => ({
    equipmentRepository: {getPlacements: async () => [], getUnits: async () => [unit]},
}))
vi.mock('@/features/active-analyzer', async (original) => ({
    ...(await original<typeof import('@/features/active-analyzer')>()),
    useActiveAnalyzer: () => [analyzer, () => {}],
}))
const unit = {id: 'unit:12', sourceId: '12', name: 'Насос', parentId: null, kind: 'unit', order: 0}
const analyzer = {id: '502', name: 'СТД-3300', model: 'СТД-3300', family: 'STD3300', modelId: 35}
const types = [
    {id: 17, name: 'Основной'},
    {id: 18, name: 'Специальный'},
    {id: 19, name: 'СКЗ'},
]
const profiles = {
    standard: [
        [1000, 16384],
        [16000, 65536],
    ],
    special: [[2000, 32768]],
    rms: [[1000, 16384]],
} as const
let router: ReturnType<typeof createMemoryRouter>

afterEach(() => {
    router?.dispose()
    queryClient.clear()
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
})

test.each([
    ['standard', 17],
    ['special', 18],
    ['rms', 19],
] as const)(
    'создание первой опоры %s открывает настоящий редактор и сохраняет правку функции',
    async (template, typeId) => {
        let stored: JsonObject | null = null
        const writes: JsonObject[] = []
        vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
            if (request.method === apiMethods.getDevices)
                return parse([
                    {
                        id: 502,
                        name: analyzer.name,
                        model_id: 35,
                        physical_model: analyzer.model,
                        device_type: 'STD3300',
                    },
                ])
            if (request.method === apiMethods.getList)
                return parse(
                    request.iface === apiIfaces.unit
                        ? [{...unitWithNumbers(12, [1, 3]), name: 'Насос', unitid: '2'}]
                        : request.iface === apiIfaces.deviceModel
                          ? [{id: 35, name: 'СТД-3300'}]
                          : request.iface === apiIfaces.catalog
                            ? [{id: 3, type: 'route'}]
                            : types.map((row) => ({...row, catalog_id: 3})),
                )
            if (request.method === apiMethods.getUnits) return parse([{id: 12, channels: []}])
            if (request.method === apiMethods.getMeasureRoutes) return parse(stored ? [stored] : [])
            if (request.method === apiMethods.getStd3300FrontendCapabilities)
                return parse({
                    frontendApiContractVersion: 2,
                    newRouteSynthesisSupported: true,
                    scalarParameterEditingSupported: false,
                    methods: {routeSave: apiMethods.putMeasureRoute},
                })
            if (request.method === apiMethods.putMeasureRoute) {
                const data = request.data as JsonObject
                writes.push(data)
                const route = data.measureRoute as JsonObject
                if (route.id === -1) {
                    const extension = route.deviceExtension as {
                        config: Std3300Creation['config']
                        synthesis: Pick<Std3300Creation, 'template' | 'groups'>
                    }
                    const items = extension.synthesis.groups
                        .flatMap((group) =>
                            profiles[template].map(([upperFreq, size]) => ({
                                group,
                                upperFreq,
                                size,
                            })),
                        )
                        .map(({group, upperFreq, size}, index) => ({
                            id: 81 + index,
                            enabled: true,
                            sortOrder: index,
                            tagAddr: String(index),
                            measurementConfig: {
                                [template]: {
                                    ...group,
                                    upperFreq,
                                    size,
                                    inputKind: 'Signal',
                                    mode: 'Ordinary',
                                    units: 'Accel',
                                    scale: 'Linear',
                                    avgCount: 0,
                                    filterFreq: 5,
                                    input: 'PlugAndPlay',
                                    deviceType: 'STD3300',
                                    unitChannelNo: null,
                                    signalValueType: 'Rms',
                                    synchronization: 'Free',
                                    warnLimit: 20,
                                    alarmLimit: 40,
                                },
                            },
                        }))
                    stored = {
                        ...route,
                        id: 8,
                        routeContractVersion: 5,
                        deviceSnapshot: null,
                        deviceExtension: {
                            kind: 'STD3300',
                            contractVersion: 1,
                            config: extension.config,
                        },
                        items,
                    }
                    return parse({
                        routeContractVersion: 5,
                        measureRoutesSaved: 1,
                        measureRouteItemsSaved: items.length,
                        routeIdMap: {'-1': 8},
                        itemIdMap: Object.fromEntries(
                            items.map((item, index) => [-index - 1, item.id]),
                        ),
                    })
                }
                stored = {...route, routeContractVersion: 5}
                return parse({
                    routeContractVersion: 5,
                    measureRoutesSaved: 1,
                    measureRouteItemsSaved: (route.items as unknown[]).length,
                    itemIdMap: null,
                    routeIdMap: null,
                })
            }
            throw new Error('Неожиданный метод: ' + request.method)
        })
        useSessionStore
            .getState()
            .setSession({user: {id: 1, name: 'Оператор', login: 'test'}, token: 'test'})
        router = createMemoryRouter(routes, {
            initialEntries: [`/routes?node=unit%3A12&action=create&createType=${typeId}`],
        })
        render(<RouterProvider router={router} />, {wrapper: AppProviders})
        const user = userEvent.setup()
        await user.click(
            await screen.findByRole('button', {name: 'Добавить опору'}, {timeout: 5000}),
        )
        const create = await screen.findByRole('dialog', {name: 'Создать маршрут и добавить опору'})
        await user.click(
            within(create).getByRole('button', {name: 'Создать маршрут и добавить опору'}),
        )
        await waitFor(
            () => expect(new URLSearchParams(router.state.location.search).get('route')).toBe('8'),
            {timeout: 5000},
        )
        await user.click(
            await screen.findByRole('button', {name: 'Раскрыть Горизонтальное'}, {timeout: 5000}),
        )
        await user.click(await screen.findByRole('button', {name: /№81$/}, {timeout: 5000}))
        const limits = within(await screen.findByRole('group', {name: 'Единицы и уставки'}))
        const warn = limits.getByRole('spinbutton', {name: 'Нижняя (предупредительная)'})
        await user.clear(warn)
        await user.type(warn, '25')
        expect(writes).toHaveLength(1)
        const actions = within(screen.getByRole('toolbar', {name: 'Действия маршрута'}))
        await user.click(actions.getByRole('button', {name: 'Сохранить'}))
        await waitFor(() => expect(writes).toHaveLength(2))
        const edited = writes[1]!.measureRoute as JsonObject
        expect(edited.id).toBe(8)
        expect(edited.deviceExtension).toMatchObject({
            config: {usedChannels: 1, channelSensitivity1: 100, channelSensitivity2: 100},
        })
        expect(
            ((edited.items as JsonObject[])[0]!.measurementConfig as JsonObject)[template],
        ).toMatchObject({warnLimit: 25})
        expect(edited.items as unknown[]).toHaveLength(profiles[template].length * 3)
    },
    15000,
)
