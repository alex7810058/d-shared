import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {apiMethods, diezApi, queryClient, ApiResponseError} from '@/shared/api'

import {AggregateCreateForm} from '../ui/actions/AggregateCreateForm'
import {summary, standardFixture, standardTransport} from './fixtures/standard-transport'

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})

test.each(['???', '????????', ''])(
    'при смене эталона с кодом «%s» сохраняет ручной ввод',
    async (sourceCode) => {
        const other = {...summary, etalonId: 6, name: 'Мотор'}
        const read = {contractVersion: 1, databaseWritePerformed: false}
        vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
            if (args.method === apiMethods.listEtalons)
                return parse({...read, items: [summary, other]})
            if (args.method === apiMethods.getEtalon) {
                const first = (args.data as {etalonId: number}).etalonId === 5
                const snapshot = structuredClone(standardFixture)
                if (first) snapshot.properties.unitid = sourceCode
                return parse({...read, ...(first ? summary : other), snapshot})
            }
            throw Error('Неожиданный запрос')
        })
        const close = vi.fn<() => void>()
        const user = userEvent.setup()
        render(
            <AppProviders>
                <AggregateCreateForm placementId={1} close={close} />
            </AppProviders>,
        )
        async function choose(label: string) {
            await user.click(await screen.findByRole('button', {name: 'Эталон'}))
            await user.click(await screen.findByRole('option', {name: label}))
        }
        const code = screen.getByLabelText('Идентификатор')
        await choose('5 — Образец')
        await waitFor(() => expect(code).toHaveValue('???'))
        await choose('6 — Мотор')
        await waitFor(() => expect(code).toHaveValue(''))
        await user.type(code, 'TEST42')
        await choose('5 — Образец')
        expect(code).toHaveValue('TEST42')
        await user.click(screen.getByRole('button', {name: 'Выйти'}))
        expect(close).toHaveBeenCalledOnce()
    },
)

test('создаёт из эталона с временным кодом и подтверждает его чтением', async () => {
    const {state} = standardTransport({properties: {...standardFixture.properties, unitid: ''}})
    const close = vi.fn<() => void>()
    const user = userEvent.setup()
    render(
        <AppProviders>
            <AggregateCreateForm placementId={1} close={close} />
        </AppProviders>,
    )
    await user.click(await screen.findByRole('button', {name: 'Эталон'}))
    await user.click(await screen.findByRole('option', {name: '5 — Образец'}))
    await waitFor(() => expect(screen.getByLabelText('Идентификатор')).toHaveValue('???'))
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    await waitFor(() => expect(close).toHaveBeenCalledOnce())
    expect(state.unit?.unitid).toBe('????????')
})

test('смена ориентации сохраняет наследование имени', async () => {
    const {request, state} = standardTransport()
    const close = vi.fn<() => void>()
    const user = userEvent.setup()
    render(
        <AppProviders>
            <AggregateCreateForm placementId={1} close={close} />
        </AppProviders>,
    )
    await user.click(await screen.findByRole('button', {name: 'Эталон'}))
    await user.click(await screen.findByRole('option', {name: '5 — Образец'}))
    const name = screen.getByLabelText('Название')
    await user.click(screen.getByRole('checkbox', {name: 'Вертикальный агрегат'}))
    expect(name).toHaveValue('')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    const data = request.mock.calls.find(([a]) => a.method === apiMethods.createUnitFromEtalon)?.[0]
        .data
    expect(data).not.toHaveProperty('name')
    expect(data).toMatchObject({autoIdentity: true, properties: {isVertical: true}})
    await waitFor(() => expect(close).toHaveBeenCalledOnce())
    expect(state.unit?.name).toBe('Типовой двигатель(В)')
})

test('длинное название копии можно исправить до отправки', async () => {
    const {request} = standardTransport()
    const user = userEvent.setup()
    render(
        <AppProviders>
            <AggregateCreateForm placementId={1} close={() => {}} />
        </AppProviders>,
    )
    await user.click(await screen.findByRole('button', {name: 'Эталон'}))
    await user.click(await screen.findByRole('option', {name: '5 — Образец'}))
    const name = screen.getByLabelText('Название')
    await user.click(name)
    await user.paste('Я'.repeat(301))
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent('300')
    expect(screen.getByRole('button', {name: 'Создать'})).toBeEnabled()
    expect(
        request.mock.calls.some(([args]) => args.method === apiMethods.createUnitFromEtalon),
    ).toBe(false)
})

test('при потере свойств новой машины повторное создание заблокировано', async () => {
    const close = vi.fn<() => void>()
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.listEtalons)
            return parse({contractVersion: 1, items: [], databaseWritePerformed: false})
        if (args.method === apiMethods.create) return parse({id: 42})
        if (args.method === apiMethods.getProperties)
            return parse({
                id: 42,
                name: 'Насос',
                unitid: 'TEST42',
                rawMaxInspectIntervalDays: 100,
                properties: {masterShaftNo: 1, monitoring: false, reportId: -1},
            })
        throw Error('Неожиданный запрос')
    })
    const user = userEvent.setup()
    render(
        <AppProviders>
            <AggregateCreateForm placementId={1} close={close} />
        </AppProviders>,
    )
    await user.click(screen.getByRole('checkbox', {name: 'Мониторинг'}))
    await user.type(screen.getByLabelText('Название'), 'Насос')
    await user.type(screen.getByLabelText('Идентификатор'), 'TEST42')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    expect(await screen.findByRole('alert')).toHaveTextContent('проверить свойства')
    expect(screen.getByRole('button', {name: 'Создать'})).toBeDisabled()
    expect(close).not.toHaveBeenCalled()
    expect(request.mock.calls.filter(([a]) => a.method === apiMethods.create)).toHaveLength(1)
})

test('занятое название оставляет форму доступной и не сбрасывает период', async () => {
    const close = vi.fn<() => void>()
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.create)
            throw new ApiResponseError('AGGREGATE_COPY_NAME_DUPLICATE')
        return parse({contractVersion: 1, databaseWritePerformed: false, items: []})
    })
    const user = userEvent.setup()
    render(
        <AppProviders>
            <AggregateCreateForm placementId={1} close={close} />
        </AppProviders>,
    )
    await user.type(screen.getByLabelText('Название'), 'Насос')
    await user.type(screen.getByLabelText('Идентификатор'), 'TEST42')
    const interval = screen.getByLabelText('Макс. период между осмотрами (дней)')
    await user.clear(interval)
    await user.type(interval, '42')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    expect(await screen.findByRole('alert')).toHaveTextContent('Такое название уже используется')
    expect(screen.getByLabelText('Название')).toHaveAttribute('aria-invalid', 'true')
    expect(interval).toHaveValue(42)
    expect(screen.getByRole('button', {name: 'Создать'})).toBeEnabled()
    expect(close).not.toHaveBeenCalled()
})

test.each(['A B', 'x'.repeat(101)])('до записи отклоняет неверный код «%s»', async (code) => {
    const {request} = standardTransport()
    const user = userEvent.setup()
    render(
        <AppProviders>
            <AggregateCreateForm placementId={1} close={() => {}} />
        </AppProviders>,
    )
    await screen.findByRole('button', {name: 'Эталон'})
    await user.type(screen.getByLabelText('Название'), 'Насос')
    await user.type(screen.getByLabelText('Идентификатор'), code)
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    expect(screen.getByLabelText('Идентификатор')).toHaveAttribute('aria-invalid', 'true')
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.create)).toBe(false)
})

test('создание без эталона доступно при ошибке чтения каталога', async () => {
    const close = vi.fn<() => void>()
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.create) return parse({id: 42})
        if (args.method === apiMethods.getProperties)
            return parse({
                id: 42,
                name: 'Насос',
                unitid: 'TEST42',
                rawMaxInspectIntervalDays: 100,
                properties: {masterShaftNo: 1, monitoring: false, reportId: -1},
            })
        throw Error('Каталог недоступен')
    })
    const user = userEvent.setup()
    render(
        <AppProviders>
            <AggregateCreateForm placementId={1} close={close} />
        </AppProviders>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить эталоны.')
    await user.type(screen.getByLabelText('Название'), 'Насос')
    await user.type(screen.getByLabelText('Идентификатор'), 'TEST42')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    await waitFor(() => expect(close).toHaveBeenCalledOnce())
})
