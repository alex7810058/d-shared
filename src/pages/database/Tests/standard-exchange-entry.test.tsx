import {fireEvent, render, screen, within, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {apiMethods, queryClient} from '@/shared/api'

import {standardTransport} from './fixtures/standard-transport'

const routers: ReturnType<typeof createMemoryRouter>[] = []
afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
    useSessionStore.getState().clearSession()
    routers.splice(0).forEach((router) => router.dispose())
})

async function openCard(editBlock = false, foreign = false) {
    const user = userEvent.setup()
    const {request} = standardTransport()
    const transport = request.getMockImplementation()!
    let revision = 7
    let reads = 0
    let snapshot: Record<string, unknown>
    request.mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.getEtalon || args.method === apiMethods.saveEtalon) {
            const result = (await transport({...args, method: apiMethods.getEtalon}, (v) => v)) as {
                snapshot: Record<string, unknown>
            }
            if (!snapshot) {
                snapshot = result.snapshot
                const config = snapshot.configuration as {shafts: object[]}
                config.shafts.push({id: 's2', number: '2', block: 'b1'})
                snapshot.availableMasterShafts = [1, 2].map((number) => ({
                    number,
                    blockId: 'b1',
                    id: 's' + number,
                }))
            }
            if (args.method === apiMethods.saveEtalon) {
                const data = args.data as {
                    properties?: object
                    configuration?: object
                    expectedRevision: number
                }
                if (data.expectedRevision !== revision) throw Error('ETALON_REVISION_CONFLICT')
                Object.assign(snapshot.properties as object, data.properties)
                Object.assign(snapshot.configuration as object, data.configuration)
                revision++
            } else if (foreign && ++reads === 2) revision++
            const changed = args.method === apiMethods.saveEtalon
            return parse({
                ...result,
                snapshot: structuredClone(snapshot),
                revision,
                changed,
                databaseWritePerformed: changed,
            })
        }
        if (args.method === apiMethods.readIntegratedEtalonPlacementsR15I)
            return Promise.resolve(parse({levels: [], placements: []}))
        return transport(args, parse)
    })
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Тест'}, token: 'test'})
    const router = createMemoryRouter(routes, {
        initialEntries: ['/database?tree=standards&referenceNode=unit:standard:5'],
    })
    routers.push(router)
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    const block = await screen.findByLabelText('Название блока')
    if (editBlock) await user.type(block, ' правка')
    fireEvent.contextMenu(await screen.findByRole('button', {name: '5 - Образец'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Свойства'}))
    const button = await screen.findByRole('button', {name: 'Обновление данных'})
    return {user, request, block, button}
}

test('из дерева эталонов открывается выбор получателей, отмена сохраняет карточку и не пишет в базу', async () => {
    const {user, request, button} = await openCard()
    expect(screen.queryByLabelText('Эталон')).not.toBeInTheDocument()
    const field = screen.getByLabelText('Название')
    await user.type(field, '2')
    expect(button).toBeDisabled()
    await user.type(field, '{Backspace}')
    expect(button).toBeEnabled()
    request.mockClear()
    await user.click(button)
    const update = within(await screen.findByRole('dialog', {name: 'Обновить связанные агрегаты'}))
    expect(update.getByText('Эталон «Образец»')).toBeVisible()
    await user.keyboard('{Escape}')
    expect(await screen.findByRole('dialog', {name: 'Свойства эталона'})).toBeVisible()
    expect(field).toHaveValue('Типовой двигатель')
    expect(request.mock.calls.map(([args]) => args.method)).toEqual([
        apiMethods.readIntegratedEtalonPlacementsR15I,
    ])
})

test('изменение одного шаблона отчёта запрещает обмен из свойств эталона', async () => {
    const {user, button} = await openCard()
    expect(button).toBeEnabled()
    await user.click(screen.getByRole('combobox', {name: 'Шаблон протокола'}))
    await user.click(await screen.findByRole('option', {name: 'Использовать шаблон по умолчанию'}))
    expect(button).toBeDisabled()
})

test('запись свойств эталона сохраняет правку блока и передаёт новую ревизию для сохранения состава', async () => {
    const {button, user, block, request} = await openCard(true)
    const properties = within(screen.getByRole('dialog', {name: 'Свойства эталона'}))
    expect(properties.getByRole('button', {name: 'Проверка конфигурации'})).toBeEnabled()
    await user.type(properties.getByLabelText('Название'), '2')
    await user.click(properties.getByRole('combobox', {name: 'Задающий вал'}))
    await user.click(screen.getByRole('option', {name: 'Вал 2'}))
    await user.click(properties.getByRole('combobox', {name: 'Шаблон протокола'}))
    await user.click(screen.getByRole('option', {name: 'Использовать шаблон по умолчанию'}))
    const save = properties.getByRole('button', {name: 'Сохранить'})
    expect(button).toBeDisabled()
    await user.click(save)
    await waitFor(() => expect(screen.queryByRole('dialog', {name: 'Свойства эталона'})).toBeNull())
    expect(block).toHaveValue('Двигатель правка')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
    const writes = request.mock.calls
        .filter(([a]) => a.method === apiMethods.saveEtalon)
        .map(([a]) => a.data)
    expect(writes).toHaveLength(2)
    expect(writes[0]).toMatchObject({
        expectedRevision: 7,
        properties: {name: 'Типовой двигатель2', masterShaftNo: 2, reportId: -1},
    })
    expect(writes[0]).not.toHaveProperty('properties.templateName')
    expect(writes[0]).not.toHaveProperty('configuration')
    expect(writes[1]).toMatchObject({
        expectedRevision: 8,
        configuration: {blocks: [{name: 'Двигатель правка'}]},
    })
    expect(writes[1]).not.toHaveProperty('properties')
})

test('при чужой ревизии свойства не подменяют черновик и не записываются', async () => {
    const {user, block, request} = await openCard(true, true)
    await user.type(screen.getByLabelText('Название'), '2')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByRole('alert')).toHaveTextContent(/Эталон изменился/)
    expect(request.mock.calls.some(([a]) => a.method === apiMethods.saveEtalon)).toBe(false)
    await user.click(screen.getByRole('button', {name: 'Выйти'}))
    expect(block).toHaveValue('Двигатель правка')
})

test('при снятии задающего вала у эталона с валами проверка оставляет окно открытым', async () => {
    const {user, request} = await openCard()
    await user.click(screen.getByRole('combobox', {name: 'Задающий вал'}))
    await user.click(screen.getByRole('option', {name: 'Не выбран'}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByText('Выберите задающий вал.')).toBeVisible()
    expect(request.mock.calls.some(([a]) => a.method === apiMethods.saveEtalon)).toBe(false)
})
