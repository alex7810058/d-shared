import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook} from '@testing-library/react'
import type {ReactNode} from 'react'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {apiMethods, diezApi, queryKeys} from '@/shared/api'
import {calculationStandardMethods} from '@/shared/api/api-methods'

import {parseRoutes} from '../../../api/parsers'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {CalculationSignal} from '../model/std510-calculation'
import {useStd510CalculationEditor} from './useStd510CalculationEditor'
import {useBatchStandardCalculationEdit} from './useStd510StandardCalculationEdit'

const signal: CalculationSignal = {
    deviceType: 'STD510',
    inputKind: 'Signal',
    mode: 'Ordinary',
    size: 8192,
    input: 'PlugAndPlay',
    units: 'Accel',
    direction: 'Vert',
    fulcrumNo: 1,
    upperFreq: 1000,
    filterFreq: 0,
    avgCount: 1,
}
const diagnostic = {
    routeContractVersion: 5,
    uid: 12,
    id: 8,
    name: 'Расчёт',
    measureRouteId: 7,
    measureRoute: {routeTypeId: 17},
    items: [
        {id: 20, diagnosisConfig: {standard: signal}, sourceMeasureItemId: 81},
        {id: 21, diagnosisConfig: {standard: {...signal, fulcrumNo: 2}}},
        {id: 22, diagnosisConfig: {standard: {...signal, fulcrumNo: 2, direction: 'Horz'}}},
    ],
}

afterEach(() => useSessionStore.getState().clearSession())
afterEach(() => vi.restoreAllMocks())

function setup(standard: boolean, family: keyof typeof familyFlags = 'STD510') {
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Оператор'}, token: 'test'})
    const client = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
    const saved = {...diagnostic, [familyFlags[family]]: standard}
    const route = parseRoutes([saved], 12, true)[0]!
    const measures = parseRoutes(
        [
            {
                routeContractVersion: 5,
                uid: 12,
                id: 7,
                routeTypeId: 17,
                targetDeviceTypeCode: 22,
                name: 'Основной',
                items: diagnostic.items.map(({id, diagnosisConfig}, sortOrder) => ({
                    id,
                    sortOrder,
                    enabled: true,
                    measurementConfig: diagnosisConfig,
                })),
            },
        ],
        12,
    )
    client.setQueryData(queryKeys.routesEditor.diagnosticCapabilities, {
        editable: true,
        preserveName: false,
    })
    client.setQueryData(queryKeys.routesEditor.calculationCapabilities(family), {edit: true})
    client.setQueryData(queryKeys.routesEditor.list(12, false), measures)
    client.setQueryData(queryKeys.routesEditor.list(12, true), [route])
    const page = {
        functionId: 20,
        route,
        routes: {
            isSuccess: true,
            data: [route],
            refetch: vi.fn<RoutesPageModel['routes']['refetch']>(),
        },
        sessionId: useSessionStore.getState().sessionId,
        routeNavigation: {
            setProtection: vi.fn<RoutesPageModel['routeNavigation']['setProtection']>(),
        },
        select: vi.fn<RoutesPageModel['select']>(),
    } as unknown as RoutesPageModel
    const wrapper = ({children}: {children: ReactNode}) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    return {client, page, route, saved, wrapper}
}

const familyFlags = {
    STD510: 'std510CalculationStandard',
    STD3300: 'std3300CalculationStandard',
    FALCON: 'falconCalculationStandard',
}

test('удаление другой опоры сохраняет открытую правку и ставит каждое удаление в очередь один раз', () => {
    const {page, route, wrapper} = setup(true)
    const {result} = renderHook(() => useBatchStandardCalculationEdit(page, vi.fn()), {wrapper})
    const [, ...removing] = route.items
    act(() => result.current.change({...signal, comment: 'Текущая правка'}))
    expect(result.current.canRemoveItems).toBe(true)
    act(() => result.current.removeItems([...removing, removing[0]!]))
    expect(result.current.removedIds).toEqual([21, 22])
    expect(result.current.body?.comment).toBe('Текущая правка')
    expect(result.current.canSave).toBe(true)
    expect(page.select).not.toHaveBeenCalled()
    act(() => result.current.cancel())
    expect(result.current.removedIds).toEqual([])
    expect(result.current.dirty).toBe(false)
})

test('V5 сохраняет правку соседней функции и допускает сохранение пустого черновика', () => {
    const {page, route, wrapper} = setup(false)
    const {result} = renderHook(() => useStd510CalculationEditor(page, 12), {wrapper})
    act(() => result.current.changeSignal({...signal, comment: 'Текущая правка'}))
    expect(result.current.canRemoveItems).toBe(true)
    act(() => result.current.removeItems(route.items.slice(1)))
    expect(result.current.items.map(({id}) => id)).toEqual([20])
    expect(result.current.signal?.comment).toBe('Текущая правка')
    expect(page.select).not.toHaveBeenCalled()
    act(() => result.current.removeItems(result.current.items))
    expect(result.current.items).toEqual([])
    expect(result.current.canSave).toBe(true)
    act(() => result.current.cancel())
    expect(result.current.items.map(({id}) => id)).toEqual([20, 21, 22])
    expect(result.current.canSave).toBe(false)
})

test.each(['STD510', 'STD3300', 'FALCON'] as const)(
    '%s подтверждает смешанное сохранение по квитанции без повторной записи',
    async (family) => {
        const {page, route, saved, wrapper, client} = setup(true, family)
        const canonical = {standard: {...signal, comment: 'Нормализованное сервером значение'}}
        const identity = {uid: 12, diagnosticRouteId: 8, measureRouteId: 7}
        const writeMethod = calculationStandardMethods[family].save
        let readAttempt = 0
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
            if (method === writeMethod)
                return parse({
                    ...identity,
                    status: 'saved',
                    routeDeleted: false,
                    changes: [
                        {
                            itemId: 20,
                            status: 'saved',
                            diagnosisConfig: canonical,
                            sourceMeasureItemId: 81,
                        },
                        {itemId: 21, status: 'deleted'},
                        {itemId: 22, status: 'deleted'},
                    ],
                })
            if (method !== apiMethods.getDiagnosticRoutes)
                throw Error(`Неожиданный метод ${method}`)
            if (++readAttempt === 1) throw Error('TIMEOUT')
            const sourceMeasureItemId = readAttempt === 2 ? 80 : 81
            return parse([
                {...saved, items: [{id: 20, diagnosisConfig: canonical, sourceMeasureItemId}]},
            ])
        })
        const {result} = renderHook(() => useBatchStandardCalculationEdit(page, vi.fn()), {wrapper})
        act(() => result.current.change({...signal, comment: 'Правка'}))
        act(() => result.current.removeItems(route.items.slice(1)))
        expect(result.current.canSave).toBe(true)
        await act(() => result.current.confirmSave())
        expect(result.current.dirty).toBe(true)
        await act(() => result.current.confirmSave())
        expect(result.current.dirty).toBe(true)
        await act(() => result.current.confirmSave())
        expect(result.current.dirty).toBe(false)
        expect(request.mock.calls.map(([r]) => r.method)).toEqual([
            writeMethod,
            apiMethods.getDiagnosticRoutes,
            apiMethods.getDiagnosticRoutes,
            apiMethods.getDiagnosticRoutes,
        ])
        expect(client.getQueryData(queryKeys.routesEditor.list(12, true))).toMatchObject([
            {items: [{id: 20, measurementConfig: canonical, raw: {sourceMeasureItemId: 81}}]},
        ])
    },
)

test.each([true, false])(
    'после потери квитанции подтверждает только точный результат смешанного пакета (%s)',
    async (matchesLink) => {
        const {page, route, saved, wrapper} = setup(true)
        const next = {...signal, comment: 'Правка'}
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
            if (method === apiMethods.saveStd510CalculationChanges) throw Error('TIMEOUT')
            if (method !== apiMethods.getDiagnosticRoutes)
                throw Error(`Неожиданный метод ${method}`)
            return parse([
                {
                    ...saved,
                    items: [
                        {
                            id: 20,
                            diagnosisConfig: {standard: next},
                            sourceMeasureItemId: matchesLink ? 81 : 80,
                        },
                    ],
                },
            ])
        })
        const {result} = renderHook(() => useBatchStandardCalculationEdit(page, vi.fn()), {wrapper})
        act(() => result.current.change(next))
        act(() => result.current.removeItems(route.items.slice(1)))
        await act(() => result.current.confirmSave())
        expect(result.current.dirty).toBe(true)
        expect(result.current.editable).toBe(false)
        expect(result.current.canRemoveItems).toBe(false)
        await act(() => result.current.confirmSave())
        expect(result.current.dirty).toBe(!matchesLink)
        expect(request.mock.calls.map(([r]) => r.method)).toEqual([
            apiMethods.saveStd510CalculationChanges,
            apiMethods.getDiagnosticRoutes,
        ])
    },
)

test('после удаления расчётной функции переходит к первой функции соседней опоры', async () => {
    const {page, saved, wrapper} = setup(true)
    vi.spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_, parse) =>
            parse({
                uid: 12,
                diagnosticRouteId: 8,
                measureRouteId: 7,
                itemId: 20,
                status: 'deleted',
                routeDeleted: false,
            }),
        )
        .mockImplementationOnce(async (_, parse) =>
            parse([{...saved, items: saved.items.slice(1)}]),
        )
    const {result} = renderHook(() => useBatchStandardCalculationEdit(page, vi.fn()), {wrapper})
    act(() => result.current.change(null))
    await act(() => result.current.confirmSave())
    expect(page.select).toHaveBeenCalledWith('function', '21')
})
