import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, fireEvent, render, renderHook, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {
    defaultPrognosis,
    readApplicationSettings,
    useInstallVibration,
} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'

import * as api from '../api/prognosis'
import {readOptions} from '../model/application-options'
import {SettingsPage} from './SettingsPage'

afterEach(() => {
    vi.restoreAllMocks()
    useSessionStore.getState().clearSession()
    localStorage.clear()
})

const input = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), {target: {value}})
const vibration = () => screen.getByRole('checkbox', {name: /Принудительно/})

function open(userId: number, profile = Promise.resolve(defaultPrognosis)) {
    useSessionStore
        .getState()
        .setSession({user: {id: userId, name: 'Оператор', login: 'operator'}, token: 'test-token'})
    const sessionId = useSessionStore.getState().sessionId!
    vi.spyOn(api, 'getPrognosisSettings').mockReturnValue(profile)
    const {unmount} = render(
        <QueryClientProvider client={new QueryClient()}>
            <SettingsPage />
        </QueryClientProvider>,
    )
    const user = userEvent.setup()
    return {
        unmount,
        sessionId,
        tab: (name: string) => user.click(screen.getByRole('tab', {name})),
        button: (name: string) => user.click(screen.getByRole('button', {name})),
        user,
    }
}

test('черновик остаётся при переключении вкладок, отмена не меняет ни профиль, ни сеанс', async () => {
    const id = 523
    const initial = readOptions(id, false)
    const {user, tab, button, sessionId} = open(id)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
        'Общие',
        'Вид',
        'Конфигурация',
        'Дополнения',
    ])
    expect(vibration()).not.toBeChecked()
    await user.click(vibration())
    await tab('Конфигурация')
    input('1-й уровень', 'Станция')
    await tab('Дополнения')
    expect(screen.getByText('Нет подключённых дополнений')).toBeVisible()
    await tab('Общие')
    expect(vibration()).toBeChecked()
    await tab('Конфигурация')
    expect(screen.getByLabelText('1-й уровень')).toHaveValue('Станция')
    await button('Отмена')
    expect(screen.getByRole('tab', {name: 'Конфигурация'})).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByLabelText('1-й уровень')).toHaveValue(initial.hierarchy.plant)
    await tab('Общие')
    expect(vibration()).not.toBeChecked()
    expect(readOptions(id, false)).toEqual(initial)
    expect(renderHook(() => useInstallVibration(sessionId)).result.current).toBe(false)
})

test('поздний ответ профиля не стирает правки, сохранение меняет только изменённые пороги и флаг сеанса', async () => {
    const id = 524
    let resolve!: (profile: typeof defaultPrognosis) => void
    const promise = new Promise<typeof defaultPrognosis>((done) => {
        resolve = done
    })
    const {user, tab, button, sessionId} = open(id, promise)
    await user.click(vibration())
    await tab('Конфигурация')
    expect(screen.getByText('Загрузка параметров прогноза…')).toBeVisible()
    input('2-й уровень', 'Отделение')
    resolve({...defaultPrognosis, maxDepth: 365, minPrb: 0.66})
    expect(await screen.findByDisplayValue('365')).toBeVisible()
    expect(screen.getByLabelText('2-й уровень')).toHaveValue('Отделение')
    input('Мин. вероятность', '0,75')
    await tab('Вид')
    await user.click(screen.getByLabelText('Генерация работ'))
    input('Мин. сила для работ', '2,75')
    await button('Сохранить')
    await waitFor(() => expect(readApplicationSettings(id).prognosis).toEqual({minPrb: 0.75}))
    expect(screen.getByRole('tab', {name: 'Вид'})).toHaveAttribute('aria-selected', 'true')
    const profile = readApplicationSettings(id)
    expect(profile.hierarchy.house).toBe('Отделение')
    expect(profile.repairJobs).toEqual({auto: true, minPrb: 0.9, minStrength: 2.75})
    expect(renderHook(() => useInstallVibration(sessionId)).result.current).toBe(true)
    expect(renderHook(() => useInstallVibration(Symbol())).result.current).toBe(false)
})

test('обновление пользователя сохраняет черновик, а новый сеанс того же оператора его сбрасывает', async () => {
    const {user, tab} = open(528)
    const operator = useSessionStore.getState().user!
    await user.click(vibration())
    await tab('Конфигурация')
    input('1-й уровень', 'Старый черновик')
    act(() => useSessionStore.setState({user: {...operator}}))
    expect(screen.getByLabelText('1-й уровень')).toHaveValue('Старый черновик')
    act(() => useSessionStore.setState({user: {...operator}, sessionId: Symbol()}))
    expect(screen.getByRole('tabpanel', {name: 'Общие'})).toBeVisible()
    expect(vibration()).not.toBeChecked()
    await tab('Конфигурация')
    expect(screen.getByLabelText('1-й уровень')).toHaveValue('Предприятие')
})

test('ошибка открывает вкладку с неверным полем и сохраняет введённый текст до исправления', async () => {
    const {tab, button} = open(525)
    await tab('Конфигурация')
    await screen.findByLabelText('Порог силы дефекта')
    input('Порог силы дефекта', '')
    input('Глубина истории', '12,5')
    await tab('Дополнения')
    await button('Сохранить')
    const invalid = await screen.findByLabelText('Порог силы дефекта')
    expect(invalid).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText('Глубина истории')).toHaveValue('12,5')
    expect(screen.getByLabelText('Глубина истории')).toHaveAttribute('aria-invalid', 'true')
    expect(readApplicationSettings(525).prognosis).toBeUndefined()
    await waitFor(() => expect(invalid).toHaveFocus())
    input('Порог силы дефекта', '1')
    await button('Сохранить')
    await waitFor(() => expect(screen.getByLabelText('Глубина истории')).toHaveFocus())
    input('Глубина истории', '200')
    await button('Сохранить')
    await waitFor(() =>
        expect(readApplicationSettings(525).prognosis).toEqual({maxStrength: 1, maxDepth: 200}),
    )
})

test('при отказе сервера можно менять локальные поля, отмена после сброса отменяет только черновик', async () => {
    const id = 526
    const {tab, button} = open(id, Promise.reject(new Error('Нет сети')))
    await tab('Конфигурация')
    expect(await screen.findByText(/Профиль сервера недоступен/)).toBeVisible()
    input('1-й уровень', 'Станция')
    await tab('Вид')
    await button('Сбросить')
    await button('Отмена')
    expect(screen.getByLabelText('Тренды сглаживания')).not.toBeChecked()
    await tab('Конфигурация')
    expect(screen.getByLabelText('1-й уровень')).toHaveValue('Предприятие')
    expect(readOptions(id, false).showSmoothed).toBe(false)
    expect(readOptions(id, false).hierarchy.plant).toBe('Предприятие')
    expect(readApplicationSettings(id).prognosis).toBeUndefined()
})

test.each([
    [529, 'Сохранить', 'settings'],
    [530, 'Сохранить', 'trends'],
    [531, 'Сбросить', 'settings'],
    [532, 'Сбросить', 'trends'],
] as const)(
    'профиль %i, «%s» при отказе записи %s предупреждает и допускает повтор',
    async (id, action, section) => {
        const {user, tab, button} = open(id)
        await tab('Вид')
        if (action === 'Сохранить') {
            await user.click(screen.getByLabelText('Тренды сглаживания'))
            input('Гармоники', '#123456')
        }
        const color = action === 'Сохранить' ? '#123456' : '#0080c0'
        const warning = vi.spyOn(toast, 'warning')
        const success = vi.spyOn(toast, 'success')
        const key = `diez.workspace.${id}.${section}`
        const write = localStorage.setItem.bind(localStorage)
        const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation((name, value) => {
            if (name === key) throw new Error('Нет места')
            write(name, value)
        })
        await button(action)
        await waitFor(() =>
            expect(warning).toHaveBeenCalledWith(expect.stringContaining('до перезапуска')),
        )
        expect(success).not.toHaveBeenCalled()
        expect(localStorage.getItem(key)).toBeNull()
        expect(readOptions(id, false)).toMatchObject({
            appearance: {harmonicsColor: color},
            showSmoothed: false,
        })
        await button('Сохранить')
        await waitFor(() => expect(warning).toHaveBeenCalledTimes(2))
        expect(success).not.toHaveBeenCalled()
        blocked.mockRestore()
        await button('Сохранить')
        await waitFor(() => expect(success).toHaveBeenCalledExactlyOnceWith('Настройки сохранены'))
        expect(localStorage.getItem(key)).toContain(
            section === 'settings' ? color : '"showSmoothed":false',
        )
    },
)

test('следующее сохранение учитывает предыдущие изменения, отмена возвращает последний сохранённый профиль', async () => {
    const id = 527
    const {user, tab, button} = open(id)
    await user.click(vibration())
    await tab('Конфигурация')
    await screen.findByLabelText('Глубина истории')
    input('Глубина истории', '75')
    await button('Сохранить')
    await waitFor(() => expect(readApplicationSettings(id).prognosis).toEqual({maxDepth: 75}))
    input('Глубина истории', '30')
    await button('Сохранить')
    await waitFor(() => expect(readApplicationSettings(id).prognosis).toEqual({maxDepth: 30}))
    await tab('Общие')
    expect(vibration()).toBeChecked()
    await user.click(vibration())
    await tab('Конфигурация')
    input('Глубина истории', '0')
    await button('Сохранить')
    await waitFor(() =>
        expect(screen.getByLabelText('Глубина истории')).toHaveAttribute('aria-invalid', 'true'),
    )
    await button('Отмена')
    expect(screen.getByLabelText('Глубина истории')).toHaveValue('30')
    expect(screen.getByLabelText('Глубина истории')).toHaveAttribute('aria-invalid', 'false')
    await tab('Общие')
    expect(vibration()).toBeChecked()
})

test('вид сохраняет флажок и горизонт прогноза тренда, проверяет ввод и сбрасывает оба поля', async () => {
    const {tab, button, user} = open(631)
    await tab('Вид')
    const label = 'Интервал прогноза тренда, дней'
    await user.click(screen.getByLabelText('Тренды прогнозов'))
    input(label, '2.5')
    await tab('Общие')
    await button('Сохранить')
    await waitFor(() => expect(screen.getByLabelText(label)).toHaveFocus())
    expect(readOptions(631, false).forecastDays).toBe(10)
    input(label, '4')
    await button('Сохранить')
    await waitFor(() =>
        expect(readOptions(631, false)).toMatchObject({showForecast: true, forecastDays: 4}),
    )
    await button('Сбросить')
    expect(readOptions(631, false)).toMatchObject({showForecast: false, forecastDays: 10})
})
