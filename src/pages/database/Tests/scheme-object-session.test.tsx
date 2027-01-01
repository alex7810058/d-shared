import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {schemeImagesApi} from '@/entities/aggregate'
import {useSessionStore} from '@/entities/session'
import {apiMethods, queryClient} from '@/shared/api'
import {Button} from '@/shared/ui/button'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {fulcrumApi} from '../api/fulcrum-api'
import {pasteBlock} from '../api/paste-block'
import {useSchemeObjectActions} from '../hooks/useSchemeObjectActions'
import {AggregateEditor} from '../ui/AggregateEditor'
import {schemeObject} from '../utils/scheme-object'
import {mockShaftApi} from './fixtures/middle-shaft'
import {workingPropertiesUnit as unit} from './fixtures/working-properties'

const routers: ReturnType<typeof createMemoryRouter>[] = []
afterEach(() => {
    routers.splice(0).forEach((router) => router.dispose())
    vi.restoreAllMocks()
    useSessionStore.getState().clearSession()
    queryClient.clear()
})

function Actions() {
    const {renderProperties, showProperties} = useSchemeObjectActions(unit.id)
    return (
        <>
            <Button onClick={() => showProperties({kind: 'shaft', id: 's2'})}>Вал</Button>
            <Button onClick={() => showProperties({kind: 'fulcrum', id: 'f2'})}>Опора</Button>
            {renderProperties()}
        </>
    )
}

function mount(working = false) {
    const router = createMemoryRouter([
        {path: '/', element: working ? <AggregateEditor original={unit} /> : <Actions />},
    ])
    routers.push(router)
    return render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
}

function setup(id: number) {
    const session = {user: {id, login: 'test', name: 'Тест'}, token: 'old'}
    useSessionStore.getState().setSession(session)
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    const {request} = mockShaftApi(false, unit)
    const user = userEvent.setup()
    const click = (name: string) => user.click(screen.getByRole('button', {name}))
    const reenter = (view: ReturnType<typeof mount>) => {
        window.dispatchEvent(new Event('diez-session-expired'))
        view.unmount()
        useSessionStore.getState().clearSession()
        useSessionStore.getState().setSession({...session, token: 'new'})
        return mount()
    }
    return {user, click, reenter, request}
}

test('правка опоры не записывает черновик рабочей базы после повторного входа', async () => {
    const {click, reenter} = setup(9241)
    const working = mount(true)
    fireEvent.change(await screen.findByLabelText('Название блока'), {
        target: {value: 'Скрытая правка'},
    })
    const scheme = reenter(working)
    await click('Опора')
    fireEvent.change(await screen.findByLabelText('Название опоры f2'), {
        target: {value: 'Изменено'},
    })
    await click('Сохранить')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const saved = aggregateDraftApi.parse(await aggregateDraftApi.read(unit.id), unit.id)
    expect(saved.blocks[0]?.name).toBe('Двигатель')
    expect(saved.fulcrums[1]?.name).toBe('Изменено')
    scheme.unmount()
    mount(true)
    expect(await screen.findByLabelText('Название блока')).toHaveValue('Скрытая правка')
    await click('Отмена')
})

test('черновик вала восстанавливается только у этого вала и удаляется при закрытии окна', async () => {
    const {click, reenter, user} = setup(9242)
    const scheme = mount()
    await click('Вал')
    fireEvent.change(await screen.findByLabelText('Название вала s2'), {
        target: {value: 'Правка вала'},
    })
    reenter(scheme)
    await click('Опора')
    await screen.findByLabelText('Название опоры f2')
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await click('Отмена')
    await click('Вал')
    expect(await screen.findByLabelText('Название вала s2')).toHaveValue('Правка вала')
    await user.keyboard('{Escape}')
    await click('Вал')
    expect(await screen.findByLabelText('Название вала s2')).toHaveValue('Выход')
})

test('обёрнутые ссылки на вал и блок разрешаются для каждой детали', () => {
    const source = {
        ...unit,
        shafts: [{id: 's', blockId: {value: 'b'}}],
        fulcrums: [{id: 'f', shaftId: {id: 's'}}],
        supplements: [{id: 'w', shaftId: {value: 's'}}],
        transmissions: [{id: 't', blockId: {id: 'b'}}],
    }
    for (const [kind, id] of [
        ['shaft', 's'],
        ['supplement', 'w'],
        ['transmission', 't'],
        ['fulcrum', 'f'],
    ] as const) {
        expect(schemeObject(source, {kind, id})?.block.id).toBe('b')
    }
})

function switchAfterPreparation() {
    const prepare = fulcrumApi.prepare.bind(fulcrumApi)
    return vi.spyOn(fulcrumApi, 'prepare').mockImplementationOnce(async (draft) => {
        const result = await prepare(draft)
        useSessionStore
            .getState()
            .setSession({user: {id: 9245, login: 'other', name: 'Другой'}, token: 'new'})
        return result
    })
}

test('не записывает блок при смене сессии после подготовки опор', async () => {
    const {request} = setup(9243)
    const {sessionId} = useSessionStore.getState()
    const prepare = switchAfterPreparation()
    await expect(
        pasteBlock(
            {unitId: unit.id, blockId: 'b'},
            unit.id,
            () => useSessionStore.getState().sessionId === sessionId,
        ),
    ).rejects.toThrow('Сессия завершена')
    expect(prepare).toHaveBeenCalledOnce()
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.update)).toBe(false)
})

test('не отправляет свойства опоры от нового пользователя после подготовки', async () => {
    const {request, click} = setup(9244)
    const prepare = switchAfterPreparation()
    mount()
    await click('Опора')
    fireEvent.change(await screen.findByLabelText('Название опоры f2'), {
        target: {value: 'Правка до смены'},
    })
    await click('Сохранить')
    await waitFor(() => expect(prepare).toHaveBeenCalledOnce())
    await waitFor(() => expect(queryClient.isMutating()).toBe(0))
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.update)).toBe(false)
})

test('передаёт в транспорт проверку сессии и контекст каждой вставки', async () => {
    const {request} = setup(9246)
    const {sessionId} = useSessionStore.getState()
    const isCurrent = () => useSessionStore.getState().sessionId === sessionId
    const source = {unitId: unit.id, blockId: 'b'}
    await pasteBlock(source, unit.id, isCurrent)
    await pasteBlock(source, unit.id, isCurrent)
    const writes = request.mock.calls.filter(([args]) => args.method === apiMethods.update)
    expect(writes).toHaveLength(2)
    for (const [args, , options] of writes) {
        expect(args.data).toMatchObject({
            blockCopy: {
                sourceUnitId: unit.id,
                expectedSourceSnapshot: 'a'.repeat(64),
                sourceBlockId: 'b',
                targetBlockId: expect.any(String),
            },
        })
        expect(options?.isCurrent).toBe(isCurrent)
    }
})

test('сохранение восстановленного вала не откатывает изменения в соседней опоре', async () => {
    const {click, reenter, request} = setup(9248)
    const error = vi.spyOn(toast, 'error').mockImplementation(() => '')
    const scheme = mount()
    await click('Вал')
    fireEvent.change(await screen.findByLabelText('Название вала s2'), {
        target: {value: 'Правка вала'},
    })
    reenter(scheme)
    await click('Опора')
    fireEvent.change(await screen.findByLabelText('Название опоры f2'), {
        target: {value: 'Правка опоры'},
    })
    await click('Сохранить')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await click('Вал')
    expect(await screen.findByLabelText('Название вала s2')).toHaveValue('Правка вала')
    await click('Сохранить')
    await waitFor(() =>
        expect(error).toHaveBeenCalledWith(expect.stringContaining('Состав агрегата изменился')),
    )
    expect(request.mock.calls.filter(([args]) => args.method === apiMethods.update)).toHaveLength(1)
    expect(screen.getByLabelText('Название вала s2')).toHaveValue('Правка вала')
    await click('Отмена')
    const saved = aggregateDraftApi.parse(await aggregateDraftApi.read(unit.id), unit.id)
    expect(saved.fulcrums[1]?.name).toBe('Правка опоры')
})
