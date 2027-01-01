import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {act, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {diagnosisRepository} from '@/entities/diagnosis'
import {apiIfaces, apiMethods, diezApi, queryClient, queryKeys} from '@/shared/api'

import {AggregateEditorActivityProvider} from '../model/editor-activity'
import {AggregatePropertiesDialog} from '../ui/actions/AggregatePropertiesDialog'
import {ConfigurationCheck} from '../ui/actions/ConfigurationCheck'
import {DatabasePage} from '../ui/DatabasePage'
import {editorTransport} from './fixtures/etalon-editor'
import {mockShaftApi, original} from './fixtures/middle-shaft'

const row = {
    id: 12,
    name: 'Насос',
    deleted_at: null,
    blocks: [
        {id: 'b', name: 'Первый блок'},
        {id: 'b2', name: 'Второй блок'},
    ],
    shafts: [],
    transmissions: [],
    fulcrums: [],
}
const routers: ReturnType<typeof createMemoryRouter>[] = []
function setup(search = '?node=unit:12') {
    const router = createMemoryRouter(
        [
            {path: '/database', element: <DatabasePage />},
            {path: '/', element: <p>Главная</p>},
        ],
        {initialEntries: ['/database' + search]},
    )
    routers.push(router)
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    return router
}
beforeEach(() => {
    vi.spyOn(toast, 'success').mockReturnValue('test')
    vi.spyOn(toast, 'error').mockReturnValue('test')
})

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
    routers.splice(0).forEach((router) => router.dispose())
})

async function openNested(tab: string, card: RegExp, section: string, add: string) {
    let saved = {...original, bearings: []}
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) =>
        parse(args.iface === apiIfaces.unit ? [saved] : []),
    )
    setup()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('tab', {name: tab}))
    const edit = screen.queryAllByRole('button', {name: card})[0]
    if (edit) await user.click(edit)
    const expand = screen.queryAllByRole('button', {name: section, expanded: false})[0]
    if (expand) await user.click(expand)
    await user.click(screen.getAllByRole('button', {name: add})[0]!)
    const refresh = async () => {
        saved = {...saved, name: 'После обновления'}
        await act(() => queryClient.invalidateQueries({queryKey: queryKeys.database.aggregate(12)}))
    }
    return {user, refresh}
}

test('фоновое чтение ждёт закрытия формы подшипника и затем обновляет чистый редактор', async () => {
    const {user, refresh} = await openNested(
        'Опоры',
        /Редактировать опору/,
        'Подшипники',
        'Добавить подшипник',
    )
    await user.click(screen.getByLabelText('Тип подшипника'))
    await user.click(screen.getByRole('option', {name: 'Скольжения'}))
    await refresh()
    expect(screen.getByLabelText('Тип подшипника')).toHaveTextContent('Скольжения')
    await user.keyboard('{Escape}')
    expect(await screen.findByText(/После обновления/)).toBeVisible()
})

test('фоновое чтение сохраняет ввод довеска до и после применения', async () => {
    const {user, refresh} = await openNested(
        'Валы',
        /Редактировать вал/,
        'Довески',
        'Добавить довесок',
    )
    await user.clear(screen.getByLabelText('Количество рабочих тел'))
    await user.type(screen.getByLabelText('Количество рабочих тел'), '8')
    await refresh()
    expect(screen.getByLabelText('Количество рабочих тел')).toHaveValue(8)
    await user.click(screen.getByRole('button', {name: 'Применить'}))
    expect(screen.getByRole('button', {name: 'Колесо 8'})).toBeVisible()
})

test('запись названия в свойствах не теряет правку блока и не откатывается при сохранении состава', async () => {
    const {request} = mockShaftApi(false, original)
    const transport = request.getMockImplementation()!
    let name = original.name
    request.mockImplementation(async (args, parse) => {
        if (
            args.method === apiMethods.getProperties ||
            args.method === apiMethods.updateProperties
        ) {
            if (args.method === apiMethods.updateProperties) {
                name = (args.data as {properties: {name: string}}).properties.name
                await transport(
                    {iface: apiIfaces.unit, method: apiMethods.update, data: {id: 12, name}},
                    (value) => value,
                )
            }
            return parse({
                contractVersion: 3,
                id: 12,
                name,
                unitid: 'P1',
                isVertical: false,
                sourceEtalon: {etalonId: 2, revision: 1},
                propertiesPersisted: true,
                rawMaxInspectIntervalDays: 90,
                properties: {
                    templateName: 'Тип',
                    masterShaftNo: 2,
                    maxInspectIntervalDays: 90,
                    monitoring: false,
                    reportId: -1,
                    sourceTemplateUnitId: null,
                },
                availableMasterShafts: original.shafts.map((s) => ({
                    id: s.id,
                    blockId: 'b',
                    number: Number(s.number),
                })),
                warnings: [],
            })
        }
        return transport(args, parse)
    })
    const router = createMemoryRouter([{path: '/database', element: <DatabasePage />}], {
        initialEntries: ['/database?node=unit:12'],
    })
    routers.push(router)
    const close = vi.fn<() => void>()
    const view = (open: boolean) => (
        <AppProviders>
            <AggregateEditorActivityProvider>
                <RouterProvider router={router} />
                {open && <AggregatePropertiesDialog id={12} close={close} />}
            </AggregateEditorActivityProvider>
        </AppProviders>
    )
    const {rerender} = render(view(false))
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Название блока'), ' правка')
    rerender(view(true))
    await user.type(await screen.findByLabelText('Название'), ' 2')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(close).toHaveBeenCalledOnce())
    rerender(view(false))
    expect(await screen.findByText(/Редуктор 2/)).toBeVisible()
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(screen.getByText(/Редуктор 2/)).toBeVisible()
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка')
    expect(
        request.mock.calls.find(([a]) => a.method === apiMethods.update)?.[0].data,
    ).not.toHaveProperty('name')
})

test('при записи блока сохраняется новое имя агрегата другого оператора', async () => {
    const {request} = mockShaftApi(false, original)
    const transport = request.getMockImplementation()!
    setup()
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Название блока'), ' правка')
    await transport(
        {
            iface: apiIfaces.unit,
            method: apiMethods.update,
            data: {id: 12, name: 'Новое имя агрегата'},
        },
        (v) => v,
    )
    await act(() => queryClient.invalidateQueries({queryKey: queryKeys.database.aggregate(12)}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(await screen.findByText(/Новое имя агрегата/)).toBeVisible()
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка')
    expect(
        request.mock.calls.find(([args]) => args.method === apiMethods.update)?.[0].data,
    ).not.toHaveProperty('name')
})

test('сбой фонового обновления не размонтирует форму и защиту несохранённых правок', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_args, parse) => parse([row]))
    const router = setup()
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Название блока'), ' правка')
    request.mockRejectedValue(Error('Нет соединения'))
    await act(() => queryClient.invalidateQueries({queryKey: queryKeys.equipment.units}))
    expect(screen.getByLabelText('Название блока')).toHaveValue('Первый блок правка')
    void router.navigate('/')
    expect(await screen.findByRole('button', {name: 'Остаться'})).toBeInTheDocument()
})

test('ошибка обновления показывает уведомление и сохраняет открытые правки', async () => {
    const notice = vi.spyOn(toast, 'error').mockReturnValue('test')
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_args, parse) => parse([row]))
    setup()
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Название блока'), ' правка')
    request.mockRejectedValue(Error('Нет соединения'))
    await act(() => queryClient.invalidateQueries({queryKey: queryKeys.database.aggregate(12)}))
    await waitFor(() =>
        expect(notice).toHaveBeenCalledWith(
            'Не удалось обновить данные. Правки остались в редакторе. Проверьте подключение и попробуйте войти заново.',
        ),
    )
    expect(screen.queryByRole('button', {name: 'Повторить обновление'})).not.toBeInTheDocument()
    expect(screen.getByLabelText('Название блока')).toHaveValue('Первый блок правка')
})

test('ссылка восстанавливает выбранные блок и вкладку, история не сбрасывает черновик', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_args, parse) => parse([row]))
    const router = setup('?node=unit:12&dbBlock=b2&dbTab=general')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Название блока'), ' правка')
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    expect(new URLSearchParams(router.state.location.search).get('dbTab')).toBe('fulcrums')
    await act(() => router.navigate(-1))
    expect(new URLSearchParams(router.state.location.search).get('dbTab')).toBe('general')
    expect(await screen.findByLabelText('Название блока')).toHaveValue('Второй блок правка')
    await user.click(screen.getByRole('button', {name: 'Первый блок'}))
    expect(screen.getByLabelText('Название блока')).toHaveValue('Первый блок')
    await act(() => router.navigate(-1))
    expect(await screen.findByLabelText('Название блока')).toHaveValue('Второй блок правка')
})

test('переход к отсутствующему агрегату не открывает предыдущий агрегат под новым URL', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_args, parse) => parse([row]))
    const router = setup()
    await screen.findByLabelText('Редактор агрегата')
    await act(() => router.navigate('/database?node=unit:13'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить агрегат')
    expect(screen.queryByLabelText('Редактор агрегата')).not.toBeInTheDocument()
})

test('при разных номерах эталон доступен для исправления, проверка и запись объясняют расхождение', async () => {
    const {card, request} = editorTransport()
    Object.assign(card.snapshot.configuration.blocks[0]!, {blockNumber: 1, number: 4})
    setup('?tree=standards&referenceNode=unit:standard:20')
    const user = userEvent.setup()
    const field = await screen.findByLabelText('Номер блока')
    await user.click(screen.getByRole('button', {name: 'Проверка конфигурации'}))
    expect(await screen.findByRole('alert')).toHaveTextContent(/разные значения.*номер блока/)
    await user.type(screen.getByLabelText('Название блока'), ' 3')
    const save = screen.getByRole('button', {name: 'Сохранить'})
    await user.click(save)
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2))
    expect(toast.error).toHaveBeenLastCalledWith(
        expect.stringMatching(/разные значения.*номер блока/),
    )
    expect(request.mock.calls.some(([r]) => r.method === apiMethods.saveEtalon)).toBe(false)
    await user.clear(field)
    await user.type(field, '2')
    await user.click(save)
    await waitFor(() => expect(card.revision).toBe(2))
    expect(card.snapshot.configuration.blocks[0]).toMatchObject({name: 'Блок 3', blockNumber: 2})
    expect(card.snapshot.configuration.blocks[0]).not.toHaveProperty('number')
})

test('в общих параметрах эталона Ref видны исходные значения, при правке периода сохраняется единая модель', async () => {
    const {card, request} = editorTransport()
    const block = card.snapshot.configuration.blocks[0]!
    Object.assign(block, {number: 1, type: 1, btwRepair: 9000, foMin: 23, foMax: 26})
    setup('?tree=standards&referenceNode=unit:standard:20')
    const user = userEvent.setup()
    const period = await screen.findByLabelText('Межремонтный период, час')
    const check = () => {
        expect(screen.getByLabelText('Номер блока')).toHaveValue(1)
        expect(screen.getByRole('combobox', {name: 'Тип блока'})).toHaveTextContent(
            'Двигатель асинхронный',
        )
        expect(screen.getByLabelText('Нижняя граница')).toHaveValue(23)
        expect(screen.getByLabelText('Верхняя граница')).toHaveValue(26)
    }
    check()
    expect(period).toHaveValue(9000)
    const save = screen.getByRole('button', {name: 'Сохранить'})
    expect(save).toBeDisabled()
    await user.clear(period)
    await user.type(period, '7500')
    await user.click(save)
    await waitFor(() => expect(card.revision).toBe(2))
    expect(request.mock.calls.find(([r]) => r.method === apiMethods.saveEtalon)?.[0].data).toEqual({
        etalonId: 20,
        expectedRevision: 1,
        configuration: {
            blocks: [
                {
                    id: 'b',
                    name: 'Блок',
                    custom: 7,
                    first_shaft: '1',
                    first_fulcrum: '1',
                    blockNumber: 1,
                    type: 1,
                    btwRepair: 7500,
                    foMin: 23,
                    foMax: 26,
                },
            ],
        },
    })
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    check()
    expect(screen.getByLabelText('Межремонтный период, час')).toHaveValue(7500)
})

test('строго проверяет открытый блок R13 по ревизии до и после правки без сохранения', async () => {
    const {request} = editorTransport()
    setup('?tree=standards&referenceNode=unit:standard:20')
    const user = userEvent.setup()
    const check = await screen.findByRole('button', {name: 'Проверка конфигурации'})
    const report = {
        contractVersion: 1,
        etalonId: 20,
        revision: 1,
        blockId: 'b',
        masterShaftNo: 1,
        status: 'incomplete',
        validationComplete: false,
        issues: [],
        unchecked: ['Механика'],
    }
    const data = {etalonId: 20, expectedRevision: 1, blockId: 'b', strict: true, masterShaftNo: 1}
    request.mockImplementationOnce(async (_, parse) => parse(report))
    await user.click(check)
    const dialog = await screen.findByRole('dialog', {
        name: 'Результаты проверки конфигурации блока',
    })
    expect(within(dialog).getByText('Механика')).toBeVisible()
    await user.click(within(dialog).getByRole('button', {name: 'Закрыть'}))
    expect(screen.queryByText('Механика')).not.toBeInTheDocument()
    expect(request.mock.lastCall?.[0]).toMatchObject({
        method: apiMethods.validateEtalonConfiguration,
        data: {...data, unit: {blocks: [{id: 'b'}]}},
    })
    await user.type(screen.getByLabelText('Нижняя граница'), '15')
    await user.type(screen.getByLabelText('Верхняя граница'), '10')
    request.mockImplementationOnce(async (_, parse) =>
        parse({
            ...report,
            status: 'invalid',
            issues: [
                {
                    code: 'NO_TARGET',
                    path: 'possible_defects[0]',
                    detail: 'Не найден второй подшипник',
                    blockId: 'b',
                    defectId: 'ds7',
                    parameterId: 18,
                    targetNumber: 1,
                    targetEntryNumber: 2,
                },
            ],
        }),
    )
    await user.click(check)
    expect(request.mock.lastCall?.[0]).toMatchObject({
        method: apiMethods.validateEtalonConfiguration,
        data: {
            ...data,
            unit: {
                blocks: [{id: 'b', foMin: 15, foMax: 10}],
                shafts: [{id: 's'}, {id: '__fp__'}],
            },
        },
    })
    const error = await screen.findByText(/Не найден второй подшипник/)
    expect(error).not.toHaveTextContent(/possible_defects|ds7|NO_TARGET/)
    expect(error).not.toHaveTextContent('элемент 2')
    await user.keyboard('{Escape}')
    expect(error).not.toBeInTheDocument()
    request.mockImplementationOnce(async (_, parse) => parse({...report, blockId: 'other'}))
    await user.click(check)
    expect(await screen.findByRole('alert')).toHaveTextContent(/Не удалось проверить/)
    expect(screen.queryByText('Механика')).not.toBeInTheDocument()
    request.mockRejectedValueOnce(Error('ETALON_REVISION_CONFLICT'))
    await user.click(check)
    expect(await screen.findByRole('alert')).toHaveTextContent(/Эталон изменился/)
    expect(screen.getByLabelText('Нижняя граница')).toHaveValue(15)
    expect(request.mock.calls.some(([r]) => r.method === apiMethods.saveEtalon)).toBe(false)
})

const standaloneStates = {
    contractVersion: 1,
    items: [
        {
            id: 'separate',
            blockId: 'b',
            fulcrumIds: ['f1'],
            processorSourceId: 29,
            processorSourceSha256: 'A'.repeat(64),
        },
    ],
}

async function openDraftCheck(standard: boolean, unit = row) {
    vi.spyOn(diagnosisRepository, 'getLatest').mockResolvedValue(null)
    const {request, card} = editorTransport()
    if (standard) Object.assign(card.snapshot, {diesEditableDiagnosticStatesV1: standaloneStates})
    else
        request.mockImplementation(async (_, parse) =>
            parse([{...unit, dies_editable_diagnostic_states: standaloneStates}]),
        )
    const id = standard ? 20 : 12
    const router = createMemoryRouter([{path: '/database', element: <DatabasePage />}], {
        initialEntries: [
            standard
                ? '/database?tree=standards&referenceNode=unit:standard:20'
                : '/database?node=unit:12&dbBlock=b2',
        ],
    })
    routers.push(router)
    render(
        <AppProviders>
            <AggregateEditorActivityProvider>
                <RouterProvider router={router} />
                <section aria-label="Свойства">
                    <ConfigurationCheck
                        id={id}
                        standardRevision={standard ? 1 : undefined}
                        properties={standard ? undefined : () => ({name: 'Насос 2', unitid: 'P1'})}
                        masterShaftNo={2}
                    />
                </section>
                {standard && (
                    <section aria-label="Другая ревизия">
                        <ConfigurationCheck id={id} standardRevision={2} />
                    </section>
                )}
                <section aria-label="Другой вид">
                    <ConfigurationCheck id={id} standardRevision={standard ? undefined : 1} />
                </section>
            </AggregateEditorActivityProvider>
        </AppProviders>,
    )
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Нижняя граница'), '15')
    const check = (label: string) =>
        user.click(
            within(screen.getByLabelText(label)).getByRole('button', {
                name: 'Проверка конфигурации',
            }),
        )
    return {request, check, id}
}

test('ошибка соседнего блока не мешает проверить выбранный блок, но блокирует проверку машины и запись', async () => {
    const neighbor = {...row.blocks[0]!, blockNumber: 1, number: 4, foMin: 0, foMax: 0}
    const {request, check} = await openDraftCheck(false, {
        ...row,
        blocks: [neighbor, row.blocks[1]!],
    })
    request.mockImplementationOnce(async (_, parse) =>
        parse({
            contractVersion: 2,
            blockId: 'b2',
            status: 'valid',
            validationComplete: true,
            issues: [],
            warnings: [],
            unchecked: [],
        }),
    )
    await check('Редактор агрегата')
    expect(request.mock.lastCall?.[0]).toMatchObject({
        method: apiMethods.validateConfiguration,
        data: {blockId: 'b2', unit: {blocks: [neighbor, {id: 'b2', foMin: 15}]}},
    })
    const result = await screen.findByRole('dialog', {
        name: 'Результаты проверки конфигурации блока',
    })
    expect(result).toHaveTextContent('Проверка завершена.')
    await userEvent.keyboard('{Escape}')
    const calls = request.mock.calls.length
    await check('Свойства')
    const conflict = /Первый блок.*разные значения.*номер блока/
    expect(await screen.findByRole('alert')).toHaveTextContent(conflict)
    await userEvent.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2))
    expect(toast.error).toHaveBeenLastCalledWith(expect.stringMatching(conflict))
    expect(request).toHaveBeenCalledTimes(calls)
})

test('отклоняет проверку изменённого блока и свойств из разных ревизий R13', async () => {
    const {request, check} = await openDraftCheck(true)
    const calls = request.mock.calls.length
    await check('Другая ревизия')
    expect(await screen.findByRole('alert')).toHaveTextContent(/Эталон изменился/)
    expect(request).toHaveBeenCalledTimes(calls)
})

test.each([false, true])(
    'проверяет весь черновик из свойств для текущего объекта (эталон %s)',
    async (standard) => {
        const {request, check, id} = await openDraftCheck(standard)
        const result = {
            status: 'incomplete',
            validationComplete: false,
            issues: [],
            warnings: [],
            unchecked: ['Связи'],
        }
        const etalonReport = {contractVersion: 1, etalonId: id, revision: 1, masterShaftNo: 2}
        request.mockImplementationOnce(async (_, parse) =>
            parse({...result, ...(standard ? etalonReport : {contractVersion: 2})}),
        )
        await check('Свойства')
        expect(await screen.findByText('Связи')).toBeVisible()
        const payload = request.mock.lastCall?.[0]
        expect(payload?.method).toBe(
            standard ? apiMethods.validateEtalonConfiguration : apiMethods.validateConfiguration,
        )
        expect(payload?.data).not.toHaveProperty('blockId')
        expect(payload?.data).toMatchObject({
            unit: {dies_editable_diagnostic_states: standaloneStates},
        })
        expect(payload?.data).toMatchObject({
            strict: true,
            masterShaftNo: 2,
            ...(standard
                ? {expectedRevision: 1, etalonId: id, unit: {blocks: [{foMin: 15}]}}
                : {unit: {name: 'Насос 2', blocks: [{id: 'b'}, {id: 'b2', foMin: 15}]}}),
        })
        request.mockImplementationOnce(async (_, parse) =>
            parse({...result, ...(standard ? {contractVersion: 2} : etalonReport)}),
        )
        if (!standard) await userEvent.keyboard('{Escape}')
        await check('Другой вид')
        expect(request.mock.lastCall?.[0].data).not.toHaveProperty('unit')
    },
)

test('редактор R13 не меняет агрегат и его схемы с тем же номером', async () => {
    const {card, request} = editorTransport()
    const aggregate = queryKeys.database.aggregate(card.etalonId)
    const images = queryKeys.equipment.schemeImages(card.etalonId)
    queryClient.setQueryData(aggregate, [{...row, id: 20}])
    queryClient.setQueryData(images, {functional: 'Агрегат', cinematic: ''})
    setup('?tree=standards&referenceNode=unit:standard:20')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Название блока'), ' правка')
    await user.click(screen.getByRole('button', {name: 'Удалить изображение'}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(card.snapshot).toMatchObject({
        configuration: {blocks: [{name: 'Блок правка', custom: 7}]},
        images: {functional: '', cinematic: 'data:image/png;base64,BB=='},
    })
    expect(request.mock.calls.map(([args]) => args.method)).toEqual([
        apiMethods.getEtalon,
        apiMethods.saveEtalon,
        apiMethods.getEtalon,
    ])
    expect(queryClient.getQueryData(aggregate)).toEqual([{...row, id: 20}])
    expect(queryClient.getQueryData(images)).toEqual({functional: 'Агрегат', cinematic: ''})
    expect(queryClient.getQueryState(aggregate)?.isInvalidated).toBe(false)
    expect(queryClient.getQueryState(images)?.isInvalidated).toBe(false)
})

test('два окна R13 сохраняют независимые черновики до явной отмены', async () => {
    const {card, request} = editorTransport()
    const open = () => {
        const router = createMemoryRouter([{path: '/database', element: <DatabasePage />}], {
            initialEntries: ['/database?tree=standards&referenceNode=unit:standard:20'],
        })
        routers.push(router)
        const view = render(
            <AppProviders>
                <QueryClientProvider client={new QueryClient()}>
                    <RouterProvider router={router} />
                </QueryClientProvider>
            </AppProviders>,
        )
        return within(view.container)
    }
    const first = open()
    const second = open()
    const user = userEvent.setup()
    await user.type(await first.findByLabelText('Название блока'), ' первый')
    await user.type(await second.findByLabelText('Название блока'), ' до отмены')
    await user.click(second.getByRole('button', {name: 'Отмена'}))
    expect(second.getByLabelText('Название блока')).toHaveValue('Блок')
    expect(request).toHaveBeenCalledTimes(2)
    await user.type(second.getByLabelText('Название блока'), ' второй')
    await user.click(first.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(first.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    await user.click(second.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('другом окне')),
    )
    expect(second.getByLabelText('Название блока')).toHaveValue('Блок второй')
    expect(second.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(first.getByLabelText('Название блока')).toHaveValue('Блок первый')
    expect(card.snapshot.configuration.blocks[0]!.name).toBe('Блок первый')
    await user.click(second.getByRole('button', {name: 'Отмена'}))
    await waitFor(() => expect(second.getByLabelText('Название блока')).toHaveValue('Блок первый'))
    expect(request.mock.calls.map(([args]) => args.method)).toEqual([
        apiMethods.getEtalon,
        apiMethods.getEtalon,
        apiMethods.saveEtalon,
        apiMethods.getEtalon,
        apiMethods.saveEtalon,
        apiMethods.getEtalon,
    ])
})

test('пустой эталон показывает имя записи до заполнения свойств типовой машины', async () => {
    const {card, request} = editorTransport()
    card.snapshot.properties.name = ''
    card.snapshot.properties.unitid = ''
    card.snapshot.configuration.blocks = []
    card.snapshot.configuration.shafts = []
    card.snapshot.configuration.fulcrums = []
    card.snapshot.configuration.bearings = []
    setup('?tree=standards&referenceNode=unit:standard:20')
    expect(await screen.findByText('Эталон А')).toBeVisible()
    await userEvent.setup().click(screen.getByRole('button', {name: 'Добавить блок'}))
    await userEvent.setup().click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(request.mock.calls[1]![0].data).not.toHaveProperty('properties')
    expect(card.snapshot.properties.name).toBe('')
    expect(card.snapshot.configuration.blocks[0]!.name).toBe('Блок 1')
})

test('в старом эталоне задаёт скорость, не меняя сохранённое ускорение', async () => {
    const {card} = editorTransport()
    Object.assign(card.snapshot.configuration.blocks[0]!, {maxVibration: '4.5'})
    setup('?tree=standards&referenceNode=unit:standard:20')
    const user = userEvent.setup()
    const field = await screen.findByLabelText('Макс. виброскорость, мм/с')
    await user.clear(field)
    await user.type(field, '7,1')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(card.snapshot.configuration.blocks[0]).toMatchObject({
            maxVibration: '4.5',
            maxSpeed: 7.1,
        }),
    )
})

test('эталон сохраняет предел виброскорости блока в мм/с и читает его обратно', async () => {
    const {card, request} = editorTransport()
    setup('?tree=standards&referenceNode=unit:standard:20')
    const user = userEvent.setup()
    const label = 'Макс. виброскорость, мм/с'
    const field = await screen.findByLabelText(label)
    await user.click(screen.getByRole('button', {name: 'Выбрать предельную виброскорость'}))
    await user.click(screen.getByRole('button', {name: /Небольшие машины.*Хорошее.*0,28 мм\/с/}))
    expect(field).toHaveValue('0,28')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(card.snapshot.configuration.blocks[0]).toMatchObject({maxSpeed: 0.28})
    expect(card.snapshot.configuration.blocks[0]).not.toHaveProperty('maxVibration')
    expect(request.mock.calls.at(-1)?.[0].method).toBe(apiMethods.getEtalon)
    expect(screen.getByLabelText(label)).toHaveValue('0,28')
})

test('после изменения свойств чистый редактор принимает новую ревизию, при вводе не заменяет черновик', async () => {
    const {card, request} = editorTransport()
    setup('?tree=standards&referenceNode=unit:standard:20')
    const user = userEvent.setup()
    await screen.findByLabelText('Название блока')
    const refresh = async () => {
        card.revision++
        card.snapshot.properties.name = 'Насос ' + card.revision
        await act(() =>
            queryClient.invalidateQueries({
                queryKey: queryKeys.database.standard('unit:standard:20'),
            }),
        )
    }
    await refresh()
    expect(await screen.findByText(/Насос 2/)).toBeVisible()
    await user.type(screen.getByLabelText('Название блока'), ' правка')
    await refresh()
    expect(screen.getByLabelText('Название блока')).toHaveValue('Блок правка')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    const save = request.mock.calls.find(([a]) => a.method === apiMethods.saveEtalon)
    expect(save?.[0].data).toMatchObject({expectedRevision: 2})
    expect(card.revision).toBe(3)
})

test('при открытии перечитывает восстановленные назначения даже при свежем кэше и бережёт последующие правки', async () => {
    const key = queryKeys.database.aggregate(row.id)
    const assignment = {
        id: 'd',
        block: 'b',
        name: 'Муфта',
        diag_state_id: 624,
        nativeWorkingDsId: 'd',
        processorSourceId: 29,
        processorSourceSha256: 'A'.repeat(64),
        fulcrums: ['f2', 'f3'],
    }
    let saved = {...row, possible_defects: [assignment]}
    queryClient.setQueryData(key, [{...row, possible_defects: []}])
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) =>
        parse(args.iface === 'unit' ? [saved] : []),
    )
    setup('?node=unit:12&dbTab=defects')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', {name: 'Муфта'}))
    const input = screen.getByLabelText('Название дефекта')
    await user.type(input, ' 1')
    saved = {...saved, possible_defects: [{...assignment, name: 'Другое имя'}]}
    await act(() => queryClient.invalidateQueries({queryKey: key}))
    expect(input).toHaveValue('Муфта 1')
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(await screen.findByRole('button', {name: 'Другое имя'})).toBeVisible()
})
