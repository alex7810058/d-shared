import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook} from '@testing-library/react'
import type {ReactNode} from 'react'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {apiMethods, diezApi, queryKeys} from '@/shared/api'

import {parseRoutes} from '../../../api/parsers'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import type {MeasureRoute} from '../../../model/types'
import {useStd500CalculationEdit} from '../hooks/useStd500CalculationEdit'

const config = {
    standard: {
        fulcrumNo: 1,
        direction: 'Vert',
        inputKind: 'Spectrum',
        mode: 'Ordinary',
        size: 1600,
        upperFreq: 1000,
        avgCount: 4,
        units: 'Accel',
        deviceType: 'AudioCard',
    },
}
const diagnostic = {
    uid: 12,
    id: 22,
    name: 'Расчёт',
    std500CalculationStandard: true,
    measureRouteId: 8,
    routeContractVersion: 5,
    items: [701, 702, 703, 704].map((id) => ({id, diagnosisConfig: config})),
}
const route = parseRoutes([diagnostic], 12, true)[0]!

afterEach(() => {
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
})

function open(functionId: number | null, {calculationReadOnly = false, deleteGroup = true} = {}) {
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Оператор'}, token: 'test'})
    const client = new QueryClient({defaultOptions: {queries: {staleTime: Infinity}}})
    const key = queryKeys.routesEditor.list(12, true)
    client.setQueryData(key, [route])
    client.setQueryData(queryKeys.routesEditor.calculationCapabilities('STD500'), {deleteGroup})
    const select = vi.fn<RoutesPageModel['select']>()
    const refetch = vi.fn<RoutesPageModel['routes']['refetch']>()
    const page = {
        route,
        functionId,
        calculationReadOnly,
        sessionId: useSessionStore.getState().sessionId,
        routeNavigation: {
            setProtection: vi.fn<RoutesPageModel['routeNavigation']['setProtection']>(),
        },
        routes: {isSuccess: true, refetch},
        select,
    } as unknown as RoutesPageModel
    const onLastRemoved = vi.fn<(id: number) => void>()
    const wrapper = ({children}: {children: ReactNode}) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const initialProps: {shownRoute: MeasureRoute; unavailable?: boolean} = {shownRoute: route}
    const editor = renderHook(
        ({shownRoute, unavailable}) =>
            useStd500CalculationEdit(
                {...page, route: shownRoute, unavailable: !!unavailable},
                onLastRemoved,
            ),
        {wrapper, initialProps},
    )
    return {...editor, select, refetch, client, key, onLastRemoved}
}

test('сохраняет накопленное удаление групп без выбранной функции', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_request, parse) =>
            parse({
                uid: 12,
                measureRouteId: 8,
                diagnosticRouteId: 22,
                status: 'saved',
                routeDeleted: false,
                changes: [701, 702, 703].map((itemId) => ({itemId, status: 'deleted'})),
            }),
        )
        .mockImplementationOnce(async (_request, parse) =>
            parse([{...diagnostic, items: [diagnostic.items[3]]}]),
        )
    const {result, select, client, key} = open(null)

    expect(result.current.canRemoveItems).toBe(true)
    act(() => result.current.removeItems(route.items.slice(0, 2)))
    act(() => result.current.removeItems(route.items.slice(1, 3)))
    expect(result.current.removedIds).toEqual([701, 702, 703])
    expect(result.current.canSave).toBe(true)
    expect(request).not.toHaveBeenCalled()

    await act(() => result.current.save())
    expect(request.mock.calls[0]?.[0]).toMatchObject({
        method: 'deleteStd500CalculationFunctions',
        data: {changes: [701, 702, 703].map((itemId) => ({itemId, diagnosisConfig: null}))},
    })
    expect(result.current.removedIds).toEqual([])
    expect(result.current.dirty).toBe(false)
    expect(client.getQueryData(key)).toMatchObject([{items: [{id: 704}]}])
    expect(select).not.toHaveBeenCalled()
})

test('отмена восстанавливает выбранную функцию из удаляемой группы', () => {
    const request = vi.spyOn(diezApi, 'request')
    const {result, refetch} = open(701)

    act(() => result.current.removeItems(route.items.slice(0, 2)))
    expect(result.current.removed).toBe(true)
    expect(result.current.editable).toBe(false)
    expect(result.current.removedIds).toEqual([701, 702])
    act(() => result.current.cancel())
    expect(result.current.removed).toBe(false)
    expect(result.current.editable).toBe(true)
    expect(result.current.removedIds).toEqual([])
    expect(refetch).toHaveBeenCalledOnce()
    expect(request).not.toHaveBeenCalled()
})

test('не добавляет групповое удаление к правке отдельной функции', () => {
    const {result} = open(701)

    act(() => result.current.change({...config.standard, avgCount: 8}))
    expect(result.current.dirty).toBe(true)
    expect(result.current.canRemoveItems).toBe(false)
    act(() => result.current.removeItems(route.items.slice(1, 3)))
    expect(result.current.removedIds).toEqual([])
    expect(result.current.body).toMatchObject({avgCount: 8})
})

test('не удаляет группы в расчётном маршруте только для чтения', () => {
    const {result} = open(null, {calculationReadOnly: true})

    expect(result.current.canRemoveItems).toBe(false)
    act(() => result.current.removeItems(route.items.slice(0, 2)))
    expect(result.current.removedIds).toEqual([])
    expect(result.current.canSave).toBe(false)
})

test('оставляет удаление одной функции доступным без поддержки групповой команды сервером', () => {
    const {result} = open(701, {deleteGroup: false})

    expect(result.current.canRemoveItems).toBe(false)
    act(() => result.current.change(null))
    expect(result.current.canSave).toBe(true)
})

test('после потери ответа подтверждает удаление группы без второго запроса на удаление', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockRejectedValueOnce(new Error('Timeout'))
        .mockImplementation(async ({method}, parse) => {
            if (method !== apiMethods.getDiagnosticRoutes) throw Error('FUNCTION_NOT_FOUND')
            return parse([{...diagnostic, items: diagnostic.items.slice(2)}])
        })
    const {result, select, client, key, rerender} = open(701)
    act(() => result.current.removeItems(route.items.slice(0, 2)))

    await act(() => result.current.save())
    expect(result.current.canSave).toBe(true)
    expect(result.current.canRemoveItems).toBe(false)
    expect(result.current.removedIds).toEqual([701, 702])
    rerender({
        shownRoute: parseRoutes([{...diagnostic, items: diagnostic.items.slice(2)}], 12, true)[0]!,
    })
    await act(() => result.current.save())

    expect(request.mock.calls.map(([r]) => r.method)).toEqual([
        apiMethods.deleteStd500CalculationFunctions,
        apiMethods.getDiagnosticRoutes,
    ])
    expect(result.current.dirty).toBe(false)
    expect(client.getQueryData(key)).toMatchObject([{items: [{id: 703}, {id: 704}]}])
    expect(select).toHaveBeenCalledWith('function', '')
})

test('после сбоя контрольного чтения подтверждает удаление последней группы', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_request, parse) =>
            parse({
                uid: 12,
                measureRouteId: 8,
                diagnosticRouteId: 22,
                status: 'saved',
                routeDeleted: true,
                changes: diagnostic.items.map(({id}) => ({itemId: id, status: 'deleted'})),
            }),
        )
        .mockRejectedValueOnce(new Error('Timeout'))
        .mockImplementation(async ({method}, parse) => {
            if (method !== apiMethods.getDiagnosticRoutes) throw Error('ROUTE_NOT_FOUND')
            return parse([])
        })
    const {result, select, client, key, onLastRemoved, rerender} = open(null)
    act(() => result.current.removeItems(route.items))

    await act(() => result.current.save())
    rerender({shownRoute: route, unavailable: true})
    expect(result.current.canSave).toBe(true)
    expect(onLastRemoved).not.toHaveBeenCalled()
    await act(() => result.current.save())

    expect(request.mock.calls.map(([r]) => r.method)).toEqual([
        apiMethods.deleteStd500CalculationFunctions,
        apiMethods.getDiagnosticRoutes,
        apiMethods.getDiagnosticRoutes,
    ])
    expect(result.current.dirty).toBe(false)
    expect(client.getQueryData(key)).toEqual([])
    expect(onLastRemoved).toHaveBeenCalledWith(8)
    expect(select).toHaveBeenCalledWith('route', '')
})

test('при повторе сохранения проверяет исходную привязку маршрута, даже если кэш обновился', async () => {
    const updated = {...diagnostic, measureRouteId: 9, items: diagnostic.items.slice(2)}
    const request = vi
        .spyOn(diezApi, 'request')
        .mockRejectedValueOnce(new Error('Timeout'))
        .mockImplementation(async (_request, parse) => parse([updated]))
    const {result, select, rerender} = open(701)
    act(() => result.current.removeItems(route.items.slice(0, 2)))

    await act(() => result.current.save())
    rerender({shownRoute: parseRoutes([updated], 12, true)[0]!})
    await act(() => result.current.save())

    expect(request.mock.calls.map(([r]) => r.method)).toEqual([
        apiMethods.deleteStd500CalculationFunctions,
        apiMethods.getDiagnosticRoutes,
    ])
    expect(result.current.dirty).toBe(true)
    expect(select).not.toHaveBeenCalled()
})

test('после удаления средней расчётной функции выбирает следующую', async () => {
    vi.spyOn(diezApi, 'request')
        .mockImplementationOnce(async (_, parse) =>
            parse({
                uid: 12,
                diagnosticRouteId: 22,
                measureRouteId: 8,
                itemId: 702,
                status: 'deleted',
                routeDeleted: false,
            }),
        )
        .mockImplementationOnce(async (_, parse) =>
            parse([{...diagnostic, items: diagnostic.items.filter((row) => row.id !== 702)}]),
        )
    const {result, select} = open(702)
    act(() => result.current.change(null))
    await act(() => result.current.save())
    expect(select).toHaveBeenCalledWith('function', '703')
})
