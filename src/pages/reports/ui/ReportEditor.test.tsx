import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {render, screen, within, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {getProtocolFile} from '@/features/diagnosis-report/api/protocol-api'
import {diezApi, apiMethods, queryKeys} from '@/shared/api'

import {ReportsPage} from './ReportsPage'

const tree = vi.hoisted(() => ({uid: 8}))
vi.mock('@/features/equipment-tree', () => ({
    useEquipmentSelection: () => ({
        tab: 'aggregates',
        selected: tree.uid ? {kind: 'unit', sourceId: String(tree.uid), name: 'ДВ-8'} : null,
    }),
}))
vi.mock('@/features/diagnosis-report/api/protocol-api', () => ({
    getProtocolFile: vi.fn<typeof getProtocolFile>(),
}))

const previous = useSessionStore.getState().user
const original = {id: 1, template: 'DiagReport', name: 'Профиль', minPrb: 'малая', minStrength: 1}
const details = {
    userName: '',
    userPosition: '',
}
const button = (name: string) => screen.getByRole('button', {name})

function setup(uid: number, supportsAppearance = true, dropAppearance = false) {
    tree.uid = uid
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
    client.setQueryData(queryKeys.home.displayedDiagnosis(8), 33)
    const items: unknown[] = [original]
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async ({method, data}, parse) => {
            if (method === apiMethods.getReportCatalog)
                return parse({items, details, ...(supportsAppearance && {supportsAppearance})})
            if (method === apiMethods.getReportPreview)
                return parse({
                    total: 13,
                    levels: {
                        малая: {
                            minimumProbability: 0.7,
                            strengths: Array.from({length: 13}, (_, i) => (i < 7 ? 2.5 : 1)),
                        },
                        средняя: {minimumProbability: 0.8, strengths: [2.5]},
                        большая: {minimumProbability: 0.9, strengths: []},
                    },
                })
            if (method === apiMethods.deleteReportTemplate) {
                items.splice(1, 1)
                return parse(data)
            }
            if (method === apiMethods.createReportTemplate) {
                if (!data || typeof data !== 'object') throw Error('Нет шаблона')
                const saved = {...data, isOwner: true, id: 1000000000, template: 'DiagReport'}
                if (dropAppearance && 'appearance' in saved) delete saved.appearance
                items.push(saved)
                return parse(saved)
            }
            throw Error('Лишний запрос')
        })
    const user = userEvent.setup()
    render(
        <QueryClientProvider client={client}>
            <ReportsPage />
        </QueryClientProvider>,
    )
    return {user, request, items}
}
afterEach(() => {
    useSessionStore.setState({user: previous})
    localStorage.removeItem('diez.workspace.1751.settings')
    vi.restoreAllMocks()
    vi.clearAllMocks()
    vi.unstubAllGlobals()
})

test('Черновик показывает подсчёт, PDF по запросу и сохраняет независимую форму', async () => {
    const {user, request, items} = setup(8)
    vi.stubGlobal(
        'URL',
        class extends URL {
            static createObjectURL = () => 'blob:preview'
            static revokeObjectURL = vi.fn<() => void>()
        },
    )
    vi.mocked(getProtocolFile).mockResolvedValue({blob: new Blob(['%PDF-1.5']), name: 'test.pdf'})
    await user.click(await screen.findByRole('button', {name: 'Добавить шаблон'}))
    expect(screen.queryByText(/доступен всем операторам/)).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Название'), 'Для ремонта')
    const strength = screen.getByLabelText('Минимальная сила')
    expect(await screen.findByText(/13 из 13/)).toBeVisible()
    await user.clear(strength)
    await user.type(strength, '2,5')
    await user.click(screen.getByRole('checkbox', {name: 'Прогноз отказа'}))
    await waitFor(() =>
        expect(request).toHaveBeenCalledWith(
            expect.objectContaining({
                method: apiMethods.getReportPreview,
                data: {diagnosisRunId: '33'},
            }),
            expect.any(Function),
        ),
    )
    expect(await screen.findByText(/7 из 13/)).toBeVisible()
    expect(
        request.mock.calls.filter(([args]) => args.method === apiMethods.getReportPreview),
    ).toHaveLength(1)
    await user.click(button('Оформление'))
    const fields = screen.getByRole('region', {name: 'Параметры шаблона'})
    expect(fields).toContainElement(screen.getByLabelText('Шапка'))
    expect(fields).not.toContainElement(button('Предпросмотр PDF'))
    expect(fields).not.toContainElement(screen.getByRole('heading', {name: 'Новый шаблон'}))
    await user.type(screen.getByLabelText('Шапка'), 'Цех № 7')
    await user.type(screen.getByLabelText('Подвал'), 'Участок контроля')
    await user.click(screen.getByRole('checkbox', {name: 'Нумеровать страницы'}))
    await user.click(
        screen.getByRole('checkbox', {name: 'Повторять шапку и логотип на каждой странице'}),
    )
    expect(getProtocolFile).not.toHaveBeenCalled()
    await user.click(button('Предпросмотр PDF'))
    const popup = within(await screen.findByRole('dialog', {name: 'Протокол'}))
    expect(popup.getByTitle('Протокол, PDF')).toHaveAttribute('src', 'blob:preview')
    const form = {
        name: 'Для ремонта',
        appearance: {
            header: 'Цех № 7',
            footer: 'Участок контроля',
            pageNumbers: true,
            repeatHeader: false,
            logoSide: 'left',
            logoSize: 'small',
        },
        minPrb: 'малая',
        minStrength: 2.5,
        blocks: {scheme: true, vibration: true, recommendations: true, forecast: false},
    }
    expect(getProtocolFile).toHaveBeenCalledWith(33, 0, expect.any(AbortSignal), form)
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    try {
        for (const format of ['docx', 'odt']) {
            await user.click(popup.getByRole('button', {name: 'Сохранить ' + format.toUpperCase()}))
            await waitFor(() =>
                expect(getProtocolFile).toHaveBeenLastCalledWith(
                    33,
                    0,
                    expect.any(AbortSignal),
                    form,
                    format,
                ),
            )
        }
        await waitFor(() => expect(download).toHaveBeenCalledTimes(2))
    } finally {
        download.mockRestore()
    }
    expect(items).toHaveLength(1)
    await user.click(popup.getByRole('button', {name: 'Закрыть'}))
    await user.click(button('Сохранить'))
    expect(await screen.findByRole('button', {name: 'Для ремонта'})).toHaveAttribute(
        'aria-pressed',
        'true',
    )
    expect(items[1]).toMatchObject(form)
    const panel = within(screen.getByRole('region', {name: 'Свойства шаблона'}))
    expect(panel.getByText('2,5')).toBeVisible()
    expect(panel.getByText('Рекомендации по ремонту')).toBeVisible()
    expect(panel.queryByText('Прогноз отказа')).not.toBeInTheDocument()
    await user.click(button('Действия: Для ремонта'))
    await user.click(button('Создать копию'))
    expect(screen.queryByText(/Исходный шаблон/)).not.toBeInTheDocument()
    expect(screen.getByLabelText('Название')).toHaveValue('Для ремонта (копия)')
    await user.click(button('Оформление'))
    expect(screen.getByLabelText('Шапка')).toHaveValue('Цех № 7')
    expect(screen.getByLabelText('Подвал')).toHaveValue('Участок контроля')
    expect(screen.getByRole('checkbox', {name: 'Нумеровать страницы'})).toBeChecked()
    expect(screen.getByRole('checkbox', {name: 'Прогноз отказа'})).not.toBeChecked()
    expect(screen.getByLabelText('Минимальная сила')).toHaveValue('2,5')
    await user.click(button('Отмена'))
    expect(items).toHaveLength(2)
})

test('Логотип можно убрать перед сохранением. Длинная строка требует исправления', async () => {
    const {user, items} = setup(0)
    const close = vi.fn<() => void>()
    vi.stubGlobal('createImageBitmap', async () => ({width: 960, height: 180, close}))
    const drawImage = vi.fn<CanvasRenderingContext2D['drawImage']>()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        drawImage,
    } as unknown as CanvasRenderingContext2D)
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/png;base64,QUJD')
    await user.click(await screen.findByRole('button', {name: 'Действия: Профиль'}))
    await user.click(button('Создать копию'))
    await user.click(button('Оформление'))
    const image = new File(['img'], 'logo.jpg', {type: 'image/jpeg'})
    await user.upload(screen.getByLabelText('Логотип'), image)
    expect(await screen.findByAltText('Логотип шаблона')).toHaveAttribute(
        'src',
        'data:image/png;base64,QUJD',
    )
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 480, 90)
    expect(close).toHaveBeenCalledOnce()
    await user.click(button('Убрать логотип'))
    expect(screen.queryByAltText('Логотип шаблона')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Подвал'), 'Я'.repeat(65))
    await user.click(button('Сохранить'))
    expect(await screen.findByText('Допустимо до 2 строк по 64 символа')).toBeVisible()
    expect(items).toHaveLength(1)
    await user.clear(screen.getByLabelText('Подвал'))
    await user.type(screen.getByLabelText('Шапка'), 'Цех')
    await user.click(button('Сохранить'))
    await waitFor(() => expect(items).toHaveLength(2))
    expect(items[1]).toMatchObject({appearance: {header: 'Цех'}})
    expect(items[1]).not.toHaveProperty('appearance.logo', expect.any(String))
})

test('Без агрегата можно скопировать встроенный шаблон, но нельзя запросить PDF или сохранить пустое имя', async () => {
    const {user, items} = setup(0, false)
    await user.click(await screen.findByRole('button', {name: 'Действия: Профиль'}))
    await user.click(button('Создать копию'))
    expect(button('Предпросмотр PDF')).toBeDisabled()
    expect(screen.getByLabelText('Название')).toHaveValue('Профиль (копия)')
    await user.clear(screen.getByLabelText('Название'))
    await user.click(button('Сохранить'))
    expect(await screen.findByText('Введите название шаблона')).toBeVisible()
    expect(items).toHaveLength(1)
    await user.type(screen.getByLabelText('Название'), 'Для цеха')
    await user.click(button('Сохранить'))
    expect(await screen.findByRole('button', {name: 'Для цеха'})).toBeVisible()
    expect(getProtocolFile).not.toHaveBeenCalled()
})

test('удаление своей формы требует подтверждения и сохраняет встроенную форму', async () => {
    useSessionStore.setState({user: {id: 1751, login: 'test', name: 'Оператор'}})
    const {user, items, request} = setup(8)
    await user.click(await screen.findByRole('button', {name: 'Добавить шаблон'}))
    await user.type(screen.getByLabelText('Название'), 'Мой шаблон')
    await user.click(button('Сохранить'))
    await user.click(await screen.findByRole('button', {name: 'Действия: Мой шаблон'}))
    await user.click(button('Удалить'))
    const confirmation = await screen.findByRole('dialog', {name: 'Удалить шаблон?'})
    expect(confirmation).toHaveTextContent('Мой шаблон')
    await user.click(button('Отмена'))
    expect(items).toHaveLength(2)
    await user.click(button('Действия: Мой шаблон'))
    await user.click(button('Удалить'))
    localStorage.setItem(
        'diez.workspace.1751.settings',
        JSON.stringify({defaultReportId: 1000000000}),
    )
    await user.click(
        within(await screen.findByRole('dialog', {name: 'Удалить шаблон?'})).getByRole('button', {
            name: 'Удалить',
        }),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(items).toHaveLength(2)
    localStorage.removeItem('diez.workspace.1751.settings')
    await user.click(button('Действия: Мой шаблон'))
    await user.click(button('Удалить'))
    await user.click(
        within(await screen.findByRole('dialog', {name: 'Удалить шаблон?'})).getByRole('button', {
            name: 'Удалить',
        }),
    )
    await waitFor(() => expect(screen.queryByText('Мой шаблон')).not.toBeInTheDocument())
    expect(request.mock.calls.map(([command]) => command)).toContainEqual(
        expect.objectContaining({method: apiMethods.deleteReportTemplate, data: {id: 1000000000}}),
    )
    expect(items).toEqual([original])
    expect(button('Профиль по умолчанию')).toHaveAttribute('aria-pressed', 'true')
})

test.each([false, true])(
    'Сохраняет черновик при несовместимом API (заявлена поддержка %s)',
    async (supported) => {
        const {user, request} = setup(0, supported, true)
        const error = vi.spyOn(toast, 'error')
        await user.click(await screen.findByRole('button', {name: 'Действия: Профиль'}))
        await user.click(button('Создать копию'))
        await user.click(button('Оформление'))
        await user.type(screen.getByLabelText('Шапка'), 'Цех')
        await user.click(screen.getByRole('checkbox', {name: 'Нумеровать страницы'}))
        await user.click(button('Сохранить'))
        await waitFor(() => expect(error).toHaveBeenCalled())
        expect(
            request.mock.calls.filter(([args]) => args.method === apiMethods.createReportTemplate),
        ).toHaveLength(supported ? 1 : 0)
        expect(screen.getByLabelText('Шапка')).toHaveValue('Цех')
        expect(screen.getByRole('checkbox', {name: 'Нумеровать страницы'})).toBeChecked()
        expect(screen.getByLabelText('Название')).toHaveValue('Профиль (копия)')
    },
)
