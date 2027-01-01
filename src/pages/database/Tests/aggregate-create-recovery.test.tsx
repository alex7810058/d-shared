import {act, fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {
    apiIfaces,
    apiMethods,
    ApiResponseError,
    diezApi,
    queryClient,
    queryKeys,
} from '@/shared/api'

import {AggregateCreateForm} from '../ui/actions/AggregateCreateForm'
import {summary, standardFixture, standardTransport} from './fixtures/standard-transport'

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})
async function submitAggregate(failure?: Error, withStandard = true) {
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const close = vi.fn<() => void>()
    const create = vi.fn<() => {id: number}>(() => {
        if (failure) {
            const error = failure
            failure = undefined
            throw error
        }
        return {id: 42}
    })
    let saved: {unitid: string; properties: {maxInspectIntervalDays: number}} | undefined
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface !== apiIfaces.unit) throw Error('Неожиданный запрос')
        const read = {contractVersion: 1, databaseWritePerformed: false}
        if (args.method === apiMethods.listEtalons) return parse({...read, items: [summary]})
        if (args.method === apiMethods.getEtalon)
            return parse({...read, ...summary, snapshot: standardFixture})
        if (args.method === apiMethods.createUnitFromEtalon)
            return parse({
                ...(args.data as object),
                contractVersion: 1,
                databaseWritePerformed: true,
                createdUnitId: create().id,
            })
        if (args.method === apiMethods.create) {
            const result = create()
            saved = args.data as typeof saved
            return parse(result)
        }
        if (args.method === apiMethods.getProperties && saved)
            return parse({
                id: 42,
                name: 'Насос',
                unitid: saved.unitid,
                rawMaxInspectIntervalDays: saved.properties.maxInspectIntervalDays,
                properties: {masterShaftNo: 1, monitoring: false, reportId: -1},
            })
        throw Error('Ошибка чтения')
    })
    const user = userEvent.setup()
    render(
        <AppProviders>
            <AggregateCreateForm placementId={1} close={close} />
        </AppProviders>,
    )
    const standard = await screen.findByRole('button', {name: 'Эталон'})
    if (withStandard) {
        await user.click(standard)
        await user.click(screen.getByRole('option', {name: '5 — Образец'}))
    }
    await user.type(screen.getByLabelText('Название'), 'Насос')
    await user.type(screen.getByLabelText('Идентификатор'), 'TEST')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    const alert = await screen.findByRole('alert')
    return {user, invalidate, alert, close, create}
}

test('обновляет дерево после создания с неподтверждённым переносом', async () => {
    const {invalidate, alert} = await submitAggregate()
    expect(alert).toHaveTextContent('42 создан')
    expect(alert.textContent?.match(/перед повтором/g)).toHaveLength(1)
    await waitFor(() =>
        expect(invalidate).toHaveBeenCalledWith({queryKey: queryKeys.equipment.units}),
    )
    expect(screen.getByRole('button', {name: 'Создать'})).toBeDisabled()
})

test('после отката позволяет изменить выбор эталона и повторить создание', async () => {
    const {user, alert, close, create} = await submitAggregate(
        new ApiResponseError('ASSIGNMENT_READBACK_MISMATCH'),
    )
    expect(alert).toHaveTextContent(/Сервер отменил изменения\.$/)
    await user.click(screen.getByRole('button', {name: 'Эталон'}))
    await user.click(screen.getByRole('option', {name: 'Без эталона'}))
    const button = screen.getByRole('button', {name: 'Создать'})
    expect(button).toBeEnabled()
    await user.click(button)
    await waitFor(() => expect(close).toHaveBeenCalledOnce())
    expect(create).toHaveBeenCalledTimes(2)
})

test('занятое название при создании из эталона позволяет исправить ввод и повторить запрос', async () => {
    const {user, alert, create} = await submitAggregate(
        new ApiResponseError('AGGREGATE_COPY_NAME_DUPLICATE'),
    )
    expect(alert).toHaveTextContent(/название уже используется/)
    expect(screen.getByLabelText('Название')).toHaveAttribute('aria-invalid', 'true')
    expect(alert).not.toHaveTextContent(/неизвестен|AGGREGATE_/)
    expect(screen.getByRole('button', {name: 'Создать'})).toBeEnabled()
    await user.type(screen.getByLabelText('Название'), ' запасной')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2))
})

test('отказ назначения при создании из эталона относится к создаваемому агрегату', async () => {
    const {alert} = await submitAggregate(new ApiResponseError('ASSIGNMENT_IDENTITY_CONFLICT: d1'))
    expect(alert).toHaveTextContent(/при создании агрегата\.$/)
    expect(screen.getByRole('button', {name: 'Создать'})).toBeEnabled()
})

test.each([
    'ETALON_UNITID_ALREADY_EXISTS',
    'AGGREGATE_UNITID_DUPLICATE: identifier already exists',
    'AGGREGATE_UNITID_LEGACY_PLACEHOLDER: use ????????',
    'AGGREGATE_PROPERTY_INVALID: unitid',
])('после отказа %s можно исправить идентификатор агрегата из эталона', async (code) => {
    const {alert, user, create} = await submitAggregate(new ApiResponseError(code))
    expect(alert).toHaveTextContent(/идентификатор/i)
    expect(alert).not.toHaveTextContent(/неизвестен|AGGREGATE_/)
    await user.type(screen.getByLabelText('Идентификатор'), '2')
    await waitFor(() => expect(alert).not.toBeInTheDocument())
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2))
})

test.each([true, false])(
    'после потери ответа нельзя отправить форму повторно, с эталоном — %s',
    async (withStandard) => {
        const {user, alert, create} = await submitAggregate(Error('TIMEOUT'), withStandard)
        await user.click(screen.getByRole('button', {name: 'Эталон'}))
        await user.click(
            screen.getByRole('option', {name: withStandard ? 'Без эталона' : '5 — Образец'}),
        )
        expect(screen.getByRole('button', {name: 'Создать'})).toBeDisabled()
        const input = screen.getByLabelText('Идентификатор')
        await user.type(input, '{Enter}')
        await act(async () => {
            fireEvent.submit(input.closest('form')!)
        })
        expect(create).toHaveBeenCalledOnce()
        expect(alert.textContent?.match(/перед повтором/g)).toHaveLength(1)
    },
)
test('устаревшая ревизия не повторяет создание и сохраняет ввод оператора', async () => {
    const {alert, create, close} = await submitAggregate(
        new ApiResponseError('ETALON_REVISION_CONFLICT'),
    )
    expect(alert).toHaveTextContent('Эталон изменился')
    expect(screen.getByLabelText('Идентификатор')).toHaveValue('TEST')
    expect(screen.getByLabelText('Название')).toHaveValue('Насос')
    expect(create).toHaveBeenCalledOnce()
    expect(close).not.toHaveBeenCalled()
})

test('создаёт из эталона без повторного ввода имени и ID', async () => {
    const {request} = standardTransport()
    const user = userEvent.setup()
    const close = vi.fn<() => void>()
    render(
        <AppProviders>
            <AggregateCreateForm placementId={1} close={close} />
        </AppProviders>,
    )
    const standard = await screen.findByRole('button', {name: 'Эталон'})
    await user.type(screen.getByLabelText('Название'), '  ')
    await user.type(screen.getByLabelText('Идентификатор'), '  ')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    expect(await screen.findByText('Введите название')).toBeVisible()
    expect(screen.getByText('Введите идентификатор')).toBeVisible()
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.create)).toBe(false)
    await user.click(standard)
    await user.click(screen.getByRole('option', {name: '5 — Образец'}))
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    await waitFor(() => expect(close).toHaveBeenCalledOnce())
    expect(
        request.mock.calls.find(([a]) => a.method === apiMethods.createUnitFromEtalon)?.[0].data,
    ).toEqual({
        etalonId: 5,
        expectedRevision: 7,
        autoIdentity: true,
        afterUnitId: null,
        placementId: 1,
    })
})

test('после отказа занятого ID без эталона оставляет ввод для исправления', async () => {
    const {user, alert, create, close} = await submitAggregate(
        new ApiResponseError('AGGREGATE_UNITID_DUPLICATE: identifier already exists'),
        false,
    )
    expect(alert).toHaveTextContent('Идентификатор уже занят')
    const interval = screen.getByLabelText('Макс. период между осмотрами (дней)')
    await user.clear(interval)
    await user.type(interval, '-1')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    expect(await screen.findByText('Укажите число от 0 до 32767.')).toBeVisible()
    expect(create).toHaveBeenCalledTimes(1)
    await user.clear(interval)
    await user.type(interval, '25')
    expect(alert).not.toHaveTextContent('AGGREGATE_')
    await user.type(screen.getByLabelText('Идентификатор'), '1')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    await waitFor(() => expect(close).toHaveBeenCalledOnce())
    expect(create).toHaveBeenCalledTimes(2)
})

test('наследует свойства эталона и оставляет введённый период при отказе записи', async () => {
    const {request} = standardTransport()
    const original = request.getMockImplementation()!
    request.mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.createUnitFromEtalon)
            throw new ApiResponseError('ETALON_UNITID_ALREADY_EXISTS')
        return original(args, parse)
    })
    const user = userEvent.setup()
    const close = vi.fn<() => void>()
    render(
        <AppProviders>
            <AggregateCreateForm placementId={1} close={close} />
        </AppProviders>,
    )
    await user.click(await screen.findByRole('button', {name: 'Эталон'}))
    await user.click(await screen.findByRole('option', {name: '5 — Образец'}))
    const interval = screen.getByLabelText('Макс. период между осмотрами (дней)')
    await waitFor(() => expect(interval).toHaveValue(101))
    expect(screen.getByRole('checkbox', {name: 'Мониторинг'})).toBeChecked()
    await user.clear(interval)
    await user.type(interval, '27')
    await user.click(screen.getByRole('button', {name: 'Создать'}))
    expect(await screen.findByRole('alert')).toHaveTextContent('Идентификатор уже занят')
    expect(interval).toHaveValue(27)
    expect(
        request.mock.calls.find(([a]) => a.method === apiMethods.createUnitFromEtalon)?.[0].data,
    ).toMatchObject({properties: {maxInspectIntervalDays: 27}})
    expect(close).not.toHaveBeenCalled()
})
