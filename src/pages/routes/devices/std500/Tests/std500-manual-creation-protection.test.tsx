import {QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import type {ReactNode} from 'react'
import {toast} from 'sonner'
import {expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {apiMethods, diezApi, queryClient} from '@/shared/api'

import {parseRoutes} from '../../../api/parsers'
import {standardPreviewRepository} from '../../../api/standard-preview-repository'
import {useRouteDraft} from '../../../hooks/useRouteDraft'
import type {ManualCreationProtection} from '../../../model/legacy-creation'
import {requests, savedEditorRoute, setStoredRoutes} from '../../../Tests/editor-flow-fixture'

function wrapper({children}: {children: ReactNode}) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

function open(protection: Omit<ManualCreationProtection, 'context'>) {
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Оператор'}, token: 'test'})
    setStoredRoutes([])
    const saved = parseRoutes([savedEditorRoute], 12)[0]!
    const route = {
        ...saved,
        id: -1,
        raw: {...saved.raw, id: -1},
        items: saved.items.map((item, index) => ({
            ...item,
            id: -index - 1,
            raw: {...item.raw, id: -index - 1},
        })),
    }
    const guarded: ManualCreationProtection = {
        ...protection,
        context: {
            uid: route.uid,
            routeTypeId: route.routeTypeId,
            name: '1234 -Насос',
            family: 'STD500',
            analyzerId: '7',
            modelId: 10,
            template: 'standard',
            fulcrumNumbers: [1],
            groups: [
                {fulcrumNo: 1, direction: 'Horz'},
                {fulcrumNo: 1, direction: 'Vert'},
                {fulcrumNo: 1, direction: 'Axial'},
            ],
        },
    }
    return renderHook(() => useRouteDraft(route, true, false, guarded), {wrapper})
}

const writes = () =>
    requests.filter((request) => request.method === apiMethods.std500RouteSaveRequest)

test('ручной стандарт с очищенным названием использует подтверждённое имя агрегата', async () => {
    const readName = vi.spyOn(standardPreviewRepository, 'getAggregateName')
    const {result} = open({current: () => true, validate: async () => {}})
    await waitFor(() => expect(result.current.canApplyStandard).toBe(true))
    act(() => result.current.rename('  '))
    await act(async () => {
        await result.current.applyStandard()
    })
    expect(writes()).toMatchObject([{data: {measureRoute: {name: '1234 -Насос'}}}])
    expect(readName).not.toHaveBeenCalled()
})

test('ручной новый маршрут не записывается, если проверка выбранного прибора отклонена', async () => {
    const error = vi.spyOn(toast, 'error')
    const validate = vi
        .fn<() => Promise<void>>()
        .mockRejectedValue(new Error('Выбранный прибор больше недоступен.'))
    const {result} = open({current: () => true, validate})
    await waitFor(() => expect(result.current.canSave).toBe(true))

    await act(async () => {
        await result.current.save()
    })

    expect(validate).toHaveBeenCalledOnce()
    expect(writes()).toHaveLength(0)
    expect(error).toHaveBeenCalledWith('Не удалось подтвердить сохранение маршрута', {
        description: 'Выбранный прибор больше недоступен.',
    })
    error.mockRestore()
})

test.each(['смена контекста', 'закрытие редактора'] as const)(
    'ручной новый маршрут не записывается после preflight: %s',
    async (change) => {
        let current = true
        let release!: () => void
        const pending = new Promise<void>((resolve) => {
            release = resolve
        })
        const request = vi.spyOn(diezApi, 'request')
        const original = request.getMockImplementation()!
        request.mockImplementation(async (input, parse) => {
            if (input.method === apiMethods.getMeasureRoutes) await pending
            return original(input, parse)
        })
        const {result, unmount} = open({current: () => current, validate: async () => {}})
        await waitFor(() => expect(result.current.canSave).toBe(true))
        let saving: ReturnType<typeof result.current.save>
        act(() => {
            saving = result.current.save()
        })
        await waitFor(() =>
            expect(
                request.mock.calls.some(([input]) => input.method === apiMethods.getMeasureRoutes),
            ).toBe(true),
        )
        if (change === 'смена контекста') current = false
        else unmount()
        await act(async () => {
            release()
            await saving
        })
        expect(writes()).toHaveLength(0)
    },
)
