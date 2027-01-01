import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {apiMethods, diezApi, queryKeys} from '@/shared/api'

import {useParameterActivity} from './useParameterActivity'

const address = {fulcrumId: 'f1', referenceParameterId: 27, targetNo: 1}
const row = {...address, pointNo: 1, processorName: 'Ток', enabled: true}
const parameter = {source: row, name: 'Ток', low: null, high: 4, value: 7}
const options = {temporary: false, wholeUnit: false, value: 9}
const uid = 1407
const activity = queryKeys.home.parameterActivity(uid)
const temporary = queryKeys.home.temporaryHighLimits(uid)

async function setup() {
    const client = new QueryClient()
    let finish!: () => void
    const saved = new Promise<void>((resolve) => {
        finish = resolve
    })
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method !== apiMethods.getDiagnosticParameterActivity) await saved
        if (args.method === apiMethods.setDiagnosticParameterHighLimit) return parse({uid})
        return parse({
            uid,
            parameters: [
                {...row, enabled: args.method !== apiMethods.setDiagnosticParameterActivity},
            ],
            highLimits: [{...address, highLimit: null}],
        })
    })
    useSessionStore.setState({sessionId: Symbol()})
    const {result, unmount} = renderHook(
        () =>
            [
                useParameterActivity(uid, true)?.(parameter),
                useParameterActivity(uid, true)?.(parameter),
            ] as const,
        {
            wrapper: ({children}) => (
                <QueryClientProvider client={client}>{children}</QueryClientProvider>
            ),
        },
    )
    await waitFor(() => expect(result.current[0]?.highLimit).toBeDefined())
    return {client, result, request, unmount, finish}
}

afterEach(() => {
    vi.restoreAllMocks()
    useSessionStore.setState({sessionId: null})
})

test.each(['активность', 'уставка'])(
    'Правка «%s» защищает обе таблицы от пересечения сохранений',
    async (kind) => {
        const {result, request, finish, client} = await setup()
        const first = result.current[0]!
        const second = result.current[1]!
        act(() => {
            if (kind === 'активность') {
                first.change!(false)
                second.highLimit!.change(options)
            } else {
                first.highLimit!.change(options)
                second.change!(false)
            }
        })
        await waitFor(() => expect(result.current[0]?.change).toBeUndefined())
        expect(result.current[1]?.highLimit).toBeUndefined()
        expect(request).toHaveBeenCalledTimes(2)
        finish()
        await waitFor(() => expect(client.isMutating()).toBe(0))
        await waitFor(() => expect(result.current[1]?.change).toBeDefined())
        expect(result.current[0]?.highLimit).toBeDefined()
    },
)

test.each(['активность', 'уставка'])(
    'При смене сеанса до отправки «%s» не использует токен нового пользователя',
    async (kind) => {
        const {result, request, finish, client, unmount} = await setup()
        act(() => {
            const first = result.current[0]!
            if (kind === 'активность') first.change!(false)
            else first.highLimit!.change(options)
        })
        const pending = client.getMutationCache().getAll()[0]!
        unmount()
        client.clear()
        useSessionStore.setState({sessionId: Symbol()})
        finish()
        await waitFor(() => expect(pending.state.status).not.toBe('pending'))
        expect(request).toHaveBeenCalledTimes(1)
        expect(client.getQueryData(activity)).toBeUndefined()
        expect(client.getQueryData(temporary)).toBeUndefined()
    },
)

test.each(['активность', 'уставка'])(
    'Поздний ответ «%s» не изменяет данные нового сеанса',
    async (kind) => {
        const {result, request, finish, client, unmount} = await setup()
        act(() => {
            const first = result.current[0]!
            if (kind === 'активность') first.change!(false)
            else first.highLimit!.change(options)
        })
        await waitFor(() => expect(request).toHaveBeenCalledTimes(2))
        const pending = client.getMutationCache().getAll()[0]!
        unmount()
        client.clear()
        useSessionStore.setState({sessionId: Symbol()})
        const fresh = [{...row, enabled: true, highLimit: 10}]
        const temporaryValues = [{...address, highLimit: 12}]
        client.setQueryData(activity, fresh)
        client.setQueryData(temporary, temporaryValues)
        finish()
        await waitFor(() => expect(pending.state.status).toBe('success'))
        expect(client.getQueryData(activity)).toEqual(fresh)
        expect(client.getQueryState(activity)?.isInvalidated).toBe(false)
        expect(client.getQueryData(temporary)).toEqual(temporaryValues)
    },
)
