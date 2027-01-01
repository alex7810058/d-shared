import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, renderHook, waitFor} from '@testing-library/react'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {readApplicationSettings} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {useReportCatalog} from './useReportCatalog'

const previous = useSessionStore.getState().user
afterEach(() => {
    useSessionStore.setState({user: previous})
    vi.restoreAllMocks()
})

test('настройки шаблона и реквизитов изолированы по операторам и не меняют исходные значения', async () => {
    const server = {
        items: [
            {id: 1, name: 'Слабые', template: 'DiagReport', minPrb: 'малая', minStrength: 1},
            {id: 3, name: 'Сильные', template: 'DiagReport', minPrb: 'большая', minStrength: 4},
        ],
        details: {
            userName: 'Иванов',
            userPosition: null,
            userCertNum: null,
            userCertDate: null,
            deviceType: 'ПР',
            deviceSerialNum: '001',
            deviceAccountNum: null,
            deviceCheckDate: null,
        },
    }
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        expect(command).toEqual({
            iface: apiIfaces.report,
            method: apiMethods.getReportCatalog,
            data: {},
        })
        return parse(server)
    })
    const user = {id: 1512, login: 'user', name: 'Диагност'}
    useSessionStore.setState({user})
    const client = new QueryClient()
    const {result, unmount} = renderHook(useReportCatalog, {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    await waitFor(() => expect(result.current.details?.userName).toBe('Иванов'))
    const details = result.current.details!
    expect(details).toEqual({userName: 'Иванов', userPosition: ''})
    act(() => result.current.setDefault(99))
    expect(result.current.defaultReportId).toBe(1)
    act(() => {
        result.current.setDefault(3)
        result.current.saveDetails({...details, userName: '', userPosition: 'Инженер'})
    })
    expect(result.current.defaultReportId).toBe(3)
    expect(readApplicationSettings(user.id).reportDetails).toEqual({
        userName: '',
        userPosition: 'Инженер',
    })
    act(() => useSessionStore.setState({user: {...user, id: 1513}}))
    expect(result.current.defaultReportId).toBe(1)
    await waitFor(() =>
        expect(result.current.details).toMatchObject({userName: 'Иванов', userPosition: ''}),
    )
    act(() => useSessionStore.setState({user}))
    expect(result.current.defaultReportId).toBe(3)
    expect(result.current.details).toMatchObject({userName: '', userPosition: 'Инженер'})
    expect(request.mock.calls.length).toBeGreaterThanOrEqual(2)
    const warning = vi.spyOn(toast, 'warning')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
        throw new Error('Нет места')
    })
    act(() => result.current.saveDetails({userName: 'Петров', userPosition: 'Инженер'}))
    expect(warning).toHaveBeenCalledWith('ФИО и должность изменены только до закрытия программы')
    expect(result.current.details?.userName).toBe('Петров')
    unmount()
    client.clear()
})
