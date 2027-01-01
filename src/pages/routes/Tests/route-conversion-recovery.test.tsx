import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import type {ReactNode} from 'react'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {RequestContextChangedError} from '@/shared/api'

import {parseRoutes} from '../api/parsers'
import {
    routeConversionRepository,
    RouteConversionUncertainError,
    type RouteConversionPlan,
} from '../api/route-conversion-repository'
import {useRouteConversion} from '../hooks/useRouteConversion'
import type {RoutesPageModel} from '../hooks/useRoutes'

const raw = {
    routeContractVersion: 5,
    uid: 12,
    id: 8,
    routeTypeId: 17,
    name: 'Обход',
    targetDeviceTypeCode: 16,
    items: [
        {
            id: 91,
            tagAddr: '91',
            enabled: true,
            sortOrder: 0,
            measurementConfig: {standard: {direction: 'Vert', fulcrumNo: 1, deviceType: 'Falcon'}},
        },
    ],
}
const source = parseRoutes([raw], 12)[0]!
const saved = parseRoutes([{...raw, targetDeviceTypeCode: 22}], 12)[0]!
const plan: RouteConversionPlan = {
    success: true,
    stage: 'route48-g3-source-preview',
    readOnly: true,
    uid: 12,
    measureRouteId: 8,
    targetDeviceTypeCode: 22,
    sourceState: 'ForeignDefined',
    sourceItemCount: 1,
    plannedItemCount: 1,
    removedItemIds: [],
    removedHeaderFields: [],
    changedItems: [],
    warnings: [],
    sourceSemanticSha256: 'A'.repeat(64),
    planSemanticSha256: 'B'.repeat(64),
    plannedMeasureRoute: saved.raw,
    deviceIoStarted: false,
}

afterEach(() => {
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
})

function setup() {
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Оператор'}, token: 'test'})
    const client = new QueryClient({defaultOptions: {queries: {gcTime: 1}}})
    const acceptSaved = vi.fn<RoutesPageModel['acceptSaved']>()
    const onCompleted = vi.fn<() => void>()
    const page = {
        routeNavigation: {
            setProtection: vi.fn<RoutesPageModel['routeNavigation']['setProtection']>(),
        },
        routes: {refetch: vi.fn<RoutesPageModel['routes']['refetch']>()},
        acceptSaved,
    } as unknown as RoutesPageModel
    const wrapper = ({children}: {children: ReactNode}) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    )
    const open = (active = true) =>
        renderHook(() => useRouteConversion(source, page, active, onCompleted), {wrapper})
    return {open, acceptSaved, onCompleted}
}

test('после согласия рассчитывает и сохраняет маршрут без второго подтверждения', async () => {
    const {open, acceptSaved} = setup()
    vi.spyOn(routeConversionRepository, 'preview').mockResolvedValue(plan)
    const apply = vi.spyOn(routeConversionRepository, 'apply').mockResolvedValue(saved)
    const editor = open()
    await act(() => editor.result.current.preview(22))
    expect(apply).toHaveBeenCalledWith(plan, true, expect.any(Function))
    expect(acceptSaved).toHaveBeenCalledWith(saved, null)
    expect(editor.result.current.plan).toBeNull()
})

test('показывает предупреждения плана при автоматическом пересчёте', async () => {
    const {open} = setup()
    vi.spyOn(routeConversionRepository, 'preview').mockResolvedValue({
        ...plan,
        warnings: ['Проверить параметры'],
    })
    vi.spyOn(routeConversionRepository, 'apply').mockResolvedValue(saved)
    const warning = vi.spyOn(toast, 'warning')
    const editor = open()
    await act(() => editor.result.current.preview(22))
    expect(warning).toHaveBeenCalledWith('Предупреждение пересчёта', {
        description: 'Проверить параметры',
    })
})

test('другой контекст ждёт запись и после неизвестного результата только читает', async () => {
    const {open, acceptSaved, onCompleted} = setup()
    const preview = vi.spyOn(routeConversionRepository, 'preview').mockResolvedValue(plan)
    let rejectApply!: (error: Error) => void
    const apply = vi.spyOn(routeConversionRepository, 'apply').mockImplementationOnce(
        () =>
            new Promise((_resolve, reject) => {
                rejectApply = reject
            }),
    )
    const reconcile = vi.spyOn(routeConversionRepository, 'reconcile').mockResolvedValue(saved)

    const first = open()
    let pending!: ReturnType<typeof first.result.current.preview>
    await act(async () => {
        pending = first.result.current.preview(22)
        await waitFor(() => expect(apply).toHaveBeenCalledOnce())
    })
    first.unmount()

    const second = open()
    await act(() => second.result.current.preview(16))
    expect(preview).toHaveBeenCalledTimes(1)
    await act(() => second.result.current.finish(true))
    expect(reconcile).not.toHaveBeenCalled()

    await act(async () => {
        rejectApply(new RouteConversionUncertainError())
        await pending
    })
    await waitFor(() => expect(second.result.current.recovery).toEqual(plan))
    expect(acceptSaved).not.toHaveBeenCalled()
    expect(onCompleted).not.toHaveBeenCalled()

    second.unmount()
    // Уходим дольше обычного времени хранения кэша без подписчиков.
    await new Promise((resolve) => setTimeout(resolve, 20))
    const original = open(false)
    expect(original.result.current.recovery).toEqual(plan)
    await act(() => original.result.current.finish(true))
    expect(apply).toHaveBeenCalledOnce()
    expect(reconcile).toHaveBeenCalledOnce()
    expect(acceptSaved).toHaveBeenCalledWith(saved, null)
    expect(onCompleted).toHaveBeenCalledOnce()
    await waitFor(() => expect(original.result.current.recovery).toBeNull())
})

test('снятие контекста перед отправкой освобождает запись без сверки', async () => {
    const {open} = setup()
    const preview = vi.spyOn(routeConversionRepository, 'preview').mockResolvedValue(plan)
    let proceed!: () => void
    vi.spyOn(routeConversionRepository, 'apply')
        .mockResolvedValue(saved)
        .mockImplementationOnce((_, __, current) => {
            return new Promise((_resolve, reject) => {
                proceed = () => {
                    expect(current?.()).toBe(false)
                    reject(new RequestContextChangedError())
                }
            })
        })
    const first = open()
    let pending!: ReturnType<typeof first.result.current.preview>
    await act(async () => {
        pending = first.result.current.preview(22)
        await waitFor(() => expect(proceed).toBeDefined())
    })
    first.unmount()
    const second = open()
    await act(async () => {
        proceed()
        await pending
    })
    expect(second.result.current.recovery).toBeNull()
    await act(() => second.result.current.preview(16))
    expect(preview).toHaveBeenCalledTimes(2)
})
