import {fireEvent, render, screen, waitFor} from '@testing-library/react'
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

import {AggregatePropertiesDialog} from '../ui/actions/AggregatePropertiesDialog'

const record = {
    contractVersion: 3,
    id: 13,
    unitid: 'P13',
    name: 'Насос',
    isVertical: false,
    propertiesPersisted: true,
    rawMaxInspectIntervalDays: 100,
    properties: {
        templateName: 'Эталон',
        masterShaftNo: null,
        maxInspectIntervalDays: 100,
        monitoring: false,
        reportId: 7,
        sourceTemplateUnitId: 2,
    },
    availableMasterShafts: [],
    warnings: [],
}

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})

function setup(update = () => record, initial = record) {
    let saved = initial
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.getOne) return parse({id: 13, tcatalog: 'STD'})
        if (args.method === apiMethods.updateProperties) saved = update()
        else if (args.method !== apiMethods.getProperties) throw Error(args.method)
        return parse(saved)
    })
    const writes = () =>
        request.mock.calls
            .map(([args]) => args)
            .filter((args) => args.method === apiMethods.updateProperties)
    const close = vi.fn<() => void>()
    const open = () =>
        render(
            <AppProviders>
                <AggregatePropertiesDialog id={13} close={close} />
            </AppProviders>,
        )
    const {unmount} = open()
    const user = userEvent.setup()
    const save = () => user.click(screen.getByRole('button', {name: 'Сохранить'}))
    return {user, save, open, close, unmount, writes, request}
}

test('записывает только новый строковый ID и перечитывает свойства по прежнему числовому ключу', async () => {
    const unitid = 'p-0013'
    const {user, save, writes, unmount, open, request} = setup(() => ({...record, unitid}))
    queryClient.setQueryData(queryKeys.database.aggregate(13), [record])
    queryClient.setQueryData(queryKeys.database.aggregate(14), [{...record, id: 14}])
    const input = await screen.findByLabelText('Идентификатор')
    await user.clear(input)
    await user.type(input, unitid)
    await save()
    expect(writes()).toEqual([
        {
            iface: apiIfaces.unit,
            method: apiMethods.updateProperties,
            data: {id: 13, properties: {unitid}},
        },
    ])
    expect(queryClient.getQueryData(queryKeys.database.aggregateProperties(13))).toEqual({
        ...record,
        unitid,
    })
    expect(queryClient.getQueryState(queryKeys.database.aggregate(13))?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(queryKeys.database.aggregate(14))?.isInvalidated).toBe(false)
    await save()
    expect(writes()).toHaveLength(1)
    unmount()
    queryClient.setQueryData(queryKeys.database.aggregateProperties(13), record)
    request.mockClear()
    open()
    expect(await screen.findByLabelText('Идентификатор')).toHaveValue(unitid)
    expect(request).toHaveBeenCalledWith(
        {iface: apiIfaces.unit, method: apiMethods.getProperties, data: {id: 13}},
        expect.any(Function),
    )
    expect(screen.getByLabelText('Эталон')).toHaveValue('STD')
})

test('дубликат в группе можно исправить без перечитывания и потери имени', async () => {
    const {user, save} = setup(() => {
        throw new ApiResponseError('AGGREGATE_COPY_NAME_DUPLICATE')
    })
    const input = await screen.findByLabelText('Название')
    await user.type(input, ' 2')
    await save()
    expect(input).toHaveAccessibleDescription('В этой группе уже есть агрегат с таким названием.')
    expect(input).toHaveValue('Насос 2')
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
})

test('подсказки берутся из активных машин без самой записи, повтор имени не блокирует сохранение', async () => {
    queryClient.setQueryData(queryKeys.equipment.units, [
        record,
        {id: 20, name: 'Рабочая машина', unitid: 'B2'},
        {id: 21, name: 'Архив', unitid: 'B3', deleted_at: '2026'},
    ])
    const {user} = setup()
    const input = await screen.findByLabelText('Название')
    await user.clear(input)
    await user.click(input)
    expect(screen.queryByRole('option', {name: 'Насос'})).toBeNull()
    expect(screen.queryByRole('option', {name: 'Архив'})).toBeNull()
    await user.click(await screen.findByRole('option', {name: 'Рабочая машина'}))
    expect(input).toHaveValue('Рабочая машина')
    expect(screen.getByText('В рабочей базе уже есть агрегат с таким названием.')).toBeVisible()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
    const code = screen.getByLabelText('Идентификатор')
    await user.clear(code)
    await user.click(code)
    await user.click(await screen.findByRole('option', {name: 'B2'}))
    expect(code).toHaveValue('B2')
})

test('подсказки допускают свободный ввод, выбор с клавиатуры и закрытие без выхода из свойств', async () => {
    queryClient.setQueryData(queryKeys.equipment.units, [
        record,
        {id: 20, name: 'Редуктор', unitid: 'P20'},
    ])
    const {user, close} = setup()
    const name = await screen.findByLabelText('Название')
    await user.clear(name)
    await user.type(name, 'ред')
    await user.keyboard('{Escape}')
    expect(close).not.toHaveBeenCalled()
    expect(name).toHaveValue('ред')
    expect(screen.queryByRole('option')).toBeNull()
    await user.type(name, 'у')
    await user.keyboard('{ArrowDown}{Enter}')
    expect(name).toHaveValue('Редуктор')
    expect(close).not.toHaveBeenCalled()
})

test('выход без сохранения не записывает правку ID', async () => {
    const {user, close, writes} = setup()
    const input = await screen.findByLabelText('Идентификатор')
    await user.type(input, 'А')
    expect(input).toHaveValue('P13А')
    await user.click(screen.getByRole('button', {name: 'Выйти'}))
    expect(close).toHaveBeenCalledOnce()
    expect(writes()).toEqual([])
})

test.each(['', ' ID', 'ID ', 'A B', 'x'.repeat(101)])(
    'не записывает недопустимый ID «%s»',
    async (unitid) => {
        const {save, writes} = setup()
        const input = await screen.findByLabelText('Идентификатор')
        fireEvent.change(input, {target: {value: unitid}})
        await save()
        expect(input).toHaveAttribute('aria-invalid', 'true')
        expect(writes()).toEqual([])
    },
)

test.each(['????????', 'x'.repeat(100)])('разрешает ID «%s»', async (unitid) => {
    const {save, writes} = setup(() => ({...record, unitid}))
    fireEvent.change(await screen.findByLabelText('Идентификатор'), {target: {value: unitid}})
    await save()
    expect(writes().map(({data}) => data)).toEqual([{id: 13, properties: {unitid}}])
})

test('показывает три вопроса при вводе и повторном открытии неназначенного кода', async () => {
    const {save, writes, close, unmount, open} = setup(() => ({...record, unitid: '????????'}))
    const input = await screen.findByLabelText('Идентификатор')
    fireEvent.change(input, {target: {value: '???'}})
    expect(input).toHaveValue('???')
    await save()
    expect(writes().map(({data}) => data)).toEqual([{id: 13, properties: {unitid: '????????'}}])
    expect(close).toHaveBeenCalledOnce()
    unmount()
    open()
    expect(await screen.findByLabelText('Идентификатор')).toHaveValue('???')
})

test('старый ID не мешает изменить только имя', async () => {
    const old = {...record, unitid: '???'}
    const {user, save, writes} = setup(() => ({...old, name: 'Насос 2'}), old)
    await user.type(await screen.findByLabelText('Название'), ' 2')
    await save()
    expect(writes().map(({data}) => data)).toEqual([{id: 13, properties: {name: 'Насос 2'}}])
})

test('занятый ID можно исправить без перечитывания и потери правок', async () => {
    const update = vi
        .fn<() => typeof record>(() => ({...record, unitid: 'P132', name: 'Насос 2'}))
        .mockImplementationOnce(() => {
            throw new ApiResponseError('AGGREGATE_UNITID_DUPLICATE')
        })
    const {user, save, writes} = setup(update)
    const input = await screen.findByLabelText('Идентификатор')
    const name = screen.getByLabelText('Название')
    await user.type(input, '1')
    await user.type(name, ' 2')
    await save()
    expect(input).toHaveAccessibleDescription('Идентификатор уже занят.')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveValue('P131')
    expect(name).toHaveValue('Насос 2')
    await user.clear(input)
    await user.type(input, 'P132')
    await save()
    expect(writes().map(({data}) => data)).toEqual([
        {id: 13, properties: {unitid: 'P131', name: 'Насос 2'}},
        {id: 13, properties: {unitid: 'P132', name: 'Насос 2'}},
    ])
    expect(input).not.toHaveAccessibleDescription('Идентификатор уже занят.')
})

test('другой ID в ответе блокирует повторную запись до перечитывания', async () => {
    const {user, save, writes} = setup(() => ({...record, unitid: 'OTHER'}))
    const input = await screen.findByLabelText('Идентификатор')
    await user.type(input, '1')
    await save()
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    expect(screen.getByRole('button', {name: 'Перечитать сохранённые свойства'})).toBeEnabled()
    expect(input).toHaveValue('P131')
    expect(writes()).toHaveLength(1)
    expect(queryClient.getQueryData(queryKeys.database.aggregateProperties(13))).toEqual(record)
})

test('после потери ответа повторяет только свои правки и сохраняет перечитанный ID', async () => {
    const saved = {...record}
    const {user, save, writes} = setup(() => {
        saved.unitid = 'NEW'
        throw Error('Нет ответа')
    }, saved)
    const name = await screen.findByLabelText('Название')
    await user.type(name, ' 2')
    await save()
    await user.click(await screen.findByRole('button', {name: 'Перечитать сохранённые свойства'}))
    await waitFor(() => expect(screen.getByLabelText('Идентификатор')).toHaveValue('NEW'))
    expect(name).toHaveValue('Насос 2')
    await save()
    expect(writes()).toHaveLength(2)
    expect(writes()[1]?.data).toEqual({id: 13, properties: {name: 'Насос 2'}})
})
