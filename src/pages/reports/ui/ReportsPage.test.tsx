import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {readApplicationSettings} from '@/entities/application-settings'
import {diagnosisRepository} from '@/entities/diagnosis'
import {useSessionStore} from '@/entities/session'
import {getProtocolFile} from '@/features/diagnosis-report/api/protocol-api'
import {diezApi, queryKeys} from '@/shared/api'

import {ReportsPage} from './ReportsPage'

const tree = vi.hoisted(() => ({uid: 1407}))
vi.mock('@/features/equipment-tree', () => ({
    useEquipmentSelection: () => ({
        tab: 'aggregates',
        selected: tree.uid ? {kind: 'unit', sourceId: String(tree.uid), name: 'ДВ-8'} : null,
    }),
}))
vi.mock('@/features/diagnosis-report/api/protocol-api', () => ({
    getProtocolFile: vi.fn<typeof getProtocolFile>(),
}))

const server = {
    items: [
        {id: 1, name: 'Со слабыми', template: 'DiagReport', minPrb: 'малая', minStrength: 1},
        {id: 2, name: 'Со средними', template: 'DiagReport', minPrb: 'средняя', minStrength: 2},
        {id: 3, name: 'С сильными', template: 'DiagReport', minPrb: 'большая', minStrength: 4},
    ],
    details: {
        userName: 'Иванов',
        userPosition: null,
        userCertNum: null,
        userCertDate: '20.04.2015',
        deviceType: 'ПР',
        deviceSerialNum: '001',
        deviceAccountNum: null,
        deviceCheckDate: null,
    },
}
const previous = useSessionStore.getState().user
const button = (name: string | RegExp) => screen.getByRole('button', {name})

function setup(userId: number) {
    const client = new QueryClient()
    useSessionStore.setState({user: {id: userId, login: 'operator', name: 'Оператор'}})
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) => parse(server))
    vi.mocked(getProtocolFile).mockResolvedValue({blob: new Blob(['%PDF-1.5']), name: 'test.pdf'})
    vi.stubGlobal(
        'URL',
        class extends URL {
            static createObjectURL = () => 'blob:test'
            static revokeObjectURL = vi.fn<(url: string) => void>()
        },
    )
    const view = render(<ReportsPage />, {
        wrapper: ({children}) => (
            <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
    })
    return {user: userEvent.setup(), client, view}
}
afterEach(() => {
    tree.uid = 1407
    vi.restoreAllMocks()
    vi.clearAllMocks()
    vi.unstubAllGlobals()
    useSessionStore.setState({user: previous})
})

test('пороги доступны для чтения с экрана и видны только в свойствах без запроса PDF', async () => {
    const latest = vi.spyOn(diagnosisRepository, 'getLatest')
    const {user} = setup(1556)
    for (const profile of server.items) {
        const name = profile.id === 1 ? 'Со слабыми по умолчанию' : profile.name
        const row = await screen.findByRole('button', {name})
        const criteria = `Вероятность от уровня «${profile.minPrb}» и сила от ${profile.minStrength}`
        expect(within(row).getByText(criteria)).toHaveClass('sr-only')
        expect(row).toHaveAccessibleDescription(criteria)
        await user.click(row)
        const panel = within(screen.getByRole('region', {name: 'Свойства шаблона'}))
        expect(panel.getByText(profile.name)).toBeVisible()
        expect(panel.getByText(profile.minPrb)).toBeVisible()
        expect(panel.getByText(String(profile.minStrength))).toBeVisible()
        expect(panel.getByText('Схема агрегата')).toBeVisible()
        expect(panel.queryByText(/@MinPrb|@MinStrength|только для чтения/)).not.toBeInTheDocument()
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    }
    expect(latest).not.toHaveBeenCalled()
    expect(getProtocolFile).not.toHaveBeenCalled()
})

test('Кнопка формирования открывает показанный диагноз с выбранным профилем, не меняя форму по умолчанию', async () => {
    const {user, client} = setup(1551)
    client.setQueryData(queryKeys.home.displayedDiagnosis(1407), 46)
    const latest = vi.spyOn(diagnosisRepository, 'getLatest')
    await user.click(await screen.findByRole('button', {name: 'С сильными'}))
    await user.click(button('Сформировать отчёт'))
    expect(await screen.findByRole('link', {name: 'Сохранить PDF'})).toHaveAttribute(
        'download',
        'test.pdf',
    )
    expect(getProtocolFile).toHaveBeenCalledWith(46, 3, expect.any(AbortSignal))
    expect(latest).not.toHaveBeenCalled()
    expect(readApplicationSettings(1551).defaultReportId).toBeUndefined()
})

test('без выбранного диагноза двойной щелчок открывает последний диагноз агрегата', async () => {
    const {user} = setup(1552)
    const latest = vi
        .spyOn(diagnosisRepository, 'getLatest')
        .mockResolvedValue({runId: 47, blocks: [], partial: false, date: '2026-04-04'})
    await user.dblClick(await screen.findByRole('button', {name: 'С сильными'}))
    await screen.findByRole('dialog', {name: 'Протокол'})
    expect(latest).toHaveBeenCalledWith(1407)
    expect(getProtocolFile).toHaveBeenCalledExactlyOnceWith(47, 3, expect.any(AbortSignal))
})

test('без агрегата можно настроить форму по умолчанию, но нельзя открыть PDF', async () => {
    tree.uid = 0
    const {user} = setup(1553)
    await user.click(await screen.findByRole('button', {name: 'Действия: С сильными'}))
    expect(screen.queryByText('Свойства')).not.toBeInTheDocument()
    expect(screen.queryByText('Удалить')).not.toBeInTheDocument()
    await user.click(button('По умолчанию'))
    expect(screen.queryByRole('button', {name: 'Свойства шаблона'})).not.toBeInTheDocument()
    expect(screen.queryByText('Отмена')).not.toBeInTheDocument()
    expect(screen.queryByText('ОК')).not.toBeInTheDocument()
    expect(button(/С сильными по умолчанию/)).toHaveAttribute('aria-pressed', 'true')
    expect(button('Сформировать отчёт')).toBeDisabled()
    expect(button('Сформировать отчёт')).toHaveAttribute('title', 'Выберите агрегат на «Главной»')
    const panel = screen.getByRole('region', {name: 'Свойства шаблона'})
    expect(within(panel).getByText('С сильными')).toBeVisible()
    expect(readApplicationSettings(1553).defaultReportId).toBe(3)
})

test('ФИО и должность сохраняются вместе, отмена не меняет профиль', async () => {
    const {user} = setup(1554)
    await user.click(await screen.findByRole('button', {name: 'Параметры отчётов'}))
    const fio = screen.getByLabelText('ФИО')
    await user.clear(fio)
    await user.type(fio, 'Петров')
    expect(within(screen.getByRole('dialog')).getAllByRole('textbox')).toHaveLength(2)
    expect(screen.queryByText('Прибор')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Должность'), 'Инженер')
    await user.click(button('Сохранить'))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await user.click(button('Параметры отчётов'))
    expect(screen.getByLabelText('ФИО')).toHaveValue('Петров')
    await user.clear(screen.getByLabelText('ФИО'))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', {name: 'Отмена'}))
    expect(readApplicationSettings(1554).reportDetails).toEqual({
        userName: 'Петров',
        userPosition: 'Инженер',
    })
})

test('смена агрегата отменяет открытие файла предыдущего агрегата', async () => {
    const {user, view} = setup(1555)
    let finish!: () => void
    const latest = vi.spyOn(diagnosisRepository, 'getLatest').mockImplementation(async () => {
        await new Promise<void>((resolve) => {
            finish = resolve
        })
        return {runId: 46, blocks: [], partial: false, date: '2026-01-01'}
    })
    await user.dblClick(await screen.findByRole('button', {name: 'С сильными'}))
    await waitFor(() => expect(latest).toHaveBeenCalledOnce())
    tree.uid = 1408
    view.rerender(<ReportsPage />)
    await act(async () => finish())
    expect(getProtocolFile).not.toHaveBeenCalled()
})

test('отмена доступна только во время формирования и сохраняет выбор', async () => {
    const {user, client} = setup(1557)
    client.setQueryData(queryKeys.home.displayedDiagnosis(1407), 46)
    let finish!: () => void
    const pdf = new Promise<Awaited<ReturnType<typeof getProtocolFile>>>((resolve) => {
        finish = () => resolve({blob: new Blob(), name: 'test.pdf'})
    })
    vi.mocked(getProtocolFile).mockReturnValueOnce(pdf)
    const row = await screen.findByRole('button', {name: 'С сильными'})
    await user.click(row)
    await user.click(button('Сформировать отчёт'))
    await user.click(await screen.findByRole('button', {name: 'Отмена'}))
    expect(vi.mocked(getProtocolFile).mock.calls[0]?.[2].aborted).toBe(true)
    await act(async () => finish())
    expect(row).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByText('Отмена')).not.toBeInTheDocument()
    await user.click(button('Сформировать отчёт'))
    expect(await screen.findByRole('link', {name: 'Сохранить PDF'})).toBeVisible()
})
