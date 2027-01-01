import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {apiMethods, diezApi, queryKeys} from '@/shared/api'

import {useOrderWorks} from './useOrderWorks'

const key = queryKeys.orders.jobs(8, 14)
const original = [{code: '1.2', name: 'Проверить зазор'}]
const edited = [{code: '1.2', name: 'Заменить вал'}]
const other = [{code: '1.2', name: 'Работа нового пользователя'}]

async function setup() {
    const client = new QueryClient()
    useSessionStore.setState({sessionId: Symbol()})
    let finish!: () => void
    const reply = new Promise<void>((resolve) => {
        finish = resolve
    })
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.getDiagnosisRepairJobs)
            return parse({uid: 8, runId: 14, items: original})
        await reply
        return parse({uid: 8, runId: 14, items: edited})
    })
    const {result, unmount} = renderHook(() => useOrderWorks(8, 14, vi.fn()), {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    await waitFor(() => expect(result.current.works).toEqual(original))
    act(() => result.current.open({kind: 'edit', index: 0}))
    request.mockClear()
    function switchSession() {
        unmount()
        client.clear()
        useSessionStore.setState({sessionId: Symbol()})
        client.setQueryData(key, other)
    }
    return {client, result, request, finish, switchSession}
}

afterEach(() => {
    vi.restoreAllMocks()
    useSessionStore.setState({sessionId: null})
})

test('запоздавшее сохранение не отменяет чтение и не подменяет работы нового сеанса', async () => {
    const {client, result, request, switchSession, finish} = await setup()
    const cancel = vi.spyOn(client, 'cancelQueries')
    act(() => result.current.save(edited))
    await waitFor(() => expect(request).toHaveBeenCalledOnce())
    expect(request.mock.calls[0]?.[0].data).toStrictEqual({
        uid: 8,
        runId: 14,
        items: [{...edited[0], diagnosisStateId: null, diagnosisArchiveOrder: null}],
        expected: [{...original[0], diagnosisStateId: null, diagnosisArchiveOrder: null}],
    })
    const options = request.mock.calls[0]?.[2]
    expect(options?.isCurrent?.()).toBe(true)
    await act(async () => {
        switchSession()
        finish()
    })
    expect(cancel).not.toHaveBeenCalled()
    expect(client.getQueryData(key)).toEqual(other)
    expect(options?.isCurrent?.()).toBe(false)
})

test('при замене ручной работы связанной удаление отправляет исходную привязку и обновляет список', async () => {
    const {result, request} = await setup()
    const warning = vi.spyOn(toast, 'warning')
    const linked = {...original[0], diagnosisStateId: 21, diagnosisArchiveOrder: 1}
    request.mockRejectedValueOnce(new Error('DIAES_REPAIR_JOBS_CHANGED'))
    request.mockImplementationOnce(async (_, parse) => parse({uid: 8, runId: 14, items: [linked]}))
    act(() => result.current.save([]))
    await waitFor(() => expect(result.current.works).toEqual([linked]))
    expect(request.mock.calls[0]?.[0].data).toMatchObject({
        items: [],
        expected: [{...original[0], diagnosisStateId: null, diagnosisArchiveOrder: null}],
    })
    expect(result.current.dialog).toBeUndefined()
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('Список работ изменился'))
})

test('сеанс проверяется ещё раз после асинхронной отмены чтения', async () => {
    const {client, result, switchSession, finish} = await setup()
    const cancel = vi.spyOn(client, 'cancelQueries').mockImplementationOnce(async () => {
        switchSession()
    })
    await act(async () => {
        result.current.save(edited)
        finish()
    })
    expect(cancel).toHaveBeenCalledOnce()
    expect(client.getQueryData(key)).toEqual(other)
})

test('старый обработчик формы не отправляет правку от имени другого пользователя', async () => {
    const {result, request, switchSession} = await setup()
    const save = result.current.save
    await act(async () => {
        switchSession()
        save(edited)
    })
    expect(request).not.toHaveBeenCalled()
})

test('если сеанс сменился до запуска мутации, сохранение не уходит на сервер', async () => {
    const {result, request, switchSession} = await setup()
    await act(async () => {
        result.current.save(edited)
        switchSession()
    })
    expect(request).not.toHaveBeenCalled()
})

test('ошибка из прошлого сеанса не сбрасывает новый список и не показывает предупреждение', async () => {
    const {client, result, request, finish, switchSession} = await setup()
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    const warning = vi.spyOn(toast, 'warning')
    request.mockImplementationOnce(async () => {
        switchSession()
        throw new Error('DIAES_REPAIR_JOBS_CHANGED')
    })
    await act(async () => {
        result.current.save(edited)
        finish()
    })
    expect(request).toHaveBeenCalledOnce()
    expect(invalidate).not.toHaveBeenCalled()
    expect(warning).not.toHaveBeenCalled()
})
