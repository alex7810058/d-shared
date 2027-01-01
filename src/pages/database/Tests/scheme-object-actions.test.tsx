import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {useState} from 'react'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {schemeImagesApi} from '@/entities/aggregate'
import {apiMethods, queryClient, queryKeys} from '@/shared/api'
import {Button} from '@/shared/ui/button'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {useSchemeObjectActions} from '../hooks/useSchemeObjectActions'
import {mockShaftApi} from './fixtures/middle-shaft'
import {workingUnitWithWheel as unit} from './fixtures/working-properties'

let router: ReturnType<typeof createMemoryRouter>
afterEach(() => {
    router?.dispose()
    vi.restoreAllMocks()
    queryClient.clear()
})

const showFulcrumParameters = vi.fn<(id: string) => void>()

function Actions() {
    const [diagnosisKey, setKey] = useState('1')
    const {showProperties, renderProperties} = useSchemeObjectActions(unit.id)
    return (
        <>
            {(
                [
                    ['block', 'b'],
                    ['shaft', 's2'],
                    ['fulcrum', 'f2'],
                    ['transmission', 't'],
                    ['supplement', 'w'],
                ] as const
            ).map(([kind, id]) => (
                <Button key={kind} onClick={() => showProperties({kind, id})}>
                    {kind}
                </Button>
            ))}
            <Button
                onClick={() => {
                    setKey('2')
                    showProperties({kind: 'fulcrum', id: 'f2'})
                }}
            >
                Другая дата
            </Button>
            {renderProperties({
                diagnosisKey,
                spinFrequencies: diagnosisKey === '1' ? {1: 50, 2: 24.75} : undefined,
                showFulcrumParameters,
            })}
        </>
    )
}

function setup(refuse = false) {
    showFulcrumParameters.mockClear()
    vi.spyOn(schemeImagesApi, 'load').mockResolvedValue({functional: '', cinematic: ''})
    const {request} = mockShaftApi(refuse ? 'Сервер отклонил запись' : false, unit)
    router = createMemoryRouter(
        [
            {
                path: '/',
                element: <Actions />,
            },
        ],
        {initialEntries: ['/?dbBlock=a&dbTab=fulcrums']},
    )
    render(
        <AppProviders>
            <RouterProvider router={router} />
        </AppProviders>,
    )
    const user = userEvent.setup()
    const click = (name: string) => user.click(screen.getByRole('button', {name}))
    const read = async () => aggregateDraftApi.parse(await aggregateDraftApi.read(12), 12)
    return {user, click, read, request}
}

test.each([
    ['block', 'Название блока'],
    ['shaft', 'Название вала s2'],
    ['fulcrum', 'Название опоры f2'],
    ['transmission', 'Тип передачи t'],
    ['supplement', 'Количество рабочих тел'],
])('открывает свойства %s на выбранной детали и закрывает без записи', async (kind, label) => {
    const {user, click, request} = setup()
    await click(kind)
    expect(await screen.findByLabelText(label)).toBeVisible()
    if (kind === 'shaft')
        fireEvent.change(screen.getByLabelText(label), {target: {value: 'Замена'}})
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.update)).toBe(false)
    expect(router.state.location.search).toBe('?dbBlock=a&dbTab=fulcrums')
})

test('записывает выбранную опору и перечитывает схему только своего агрегата', async () => {
    const {click, read} = setup()
    const key = queryKeys.home.aggregateScheme(12)
    const other = queryKeys.home.aggregateScheme(13)
    for (const k of [key, other]) queryClient.setQueryData(k, {})
    await click('fulcrum')
    fireEvent.change(await screen.findByLabelText('Название опоры f2'), {
        target: {value: 'Изменено'},
    })
    await click('Сохранить')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect((await read()).fulcrums.map((item) => item.name)).toEqual(['Первая', 'Изменено'])
    expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(other)?.isInvalidated).toBe(false)
})

test('после отказа записи сохраняет правки в диалоге до отмены', async () => {
    const {click, read} = setup(true)
    await click('block')
    fireEvent.change(await screen.findByLabelText('Название блока'), {target: {value: 'Изменено'}})
    await click('Сохранить')
    expect(await screen.findByText('Сервер отклонил запись')).toBeVisible()
    expect(screen.getByLabelText('Название блока')).toHaveValue('Изменено')
    await click('Отмена')
    expect((await read()).blocks[1]?.name).toBe('Насос')
})

test('показывает все вкладки выбранного блока без подмены сохранённой вкладкой рабочей базы', async () => {
    const {user, click} = setup()
    await click('block')
    expect(await screen.findByLabelText('Название блока')).toHaveValue('Насос')
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
        'Общие',
        'Передачи',
        'Валы',
        'Опоры',
        'Дефекты',
    ])
    await user.click(screen.getByRole('tab', {name: 'Опоры'}))
    const point = screen.getByRole('button', {name: 'Редактировать опору f2'})
    expect(point).toBeVisible()
    expect(point.parentElement).toHaveClass('hover:bg-accent-10')
    expect(screen.getByRole('button', {name: 'Удалить опору f2'})).toHaveClass(
        'hover:bg-transparent',
    )
    await click('Отмена')
    expect(router.state.location.search).toBe('?dbBlock=a&dbTab=fulcrums')
})

test('сохраняет число рабочих тел выбранного колеса', async () => {
    const {click, read} = setup()
    await click('supplement')
    fireEvent.change(await screen.findByLabelText('Количество рабочих тел'), {
        target: {value: '13'},
    })
    await click('Сохранить')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect((await read()).supplements).toEqual([
        expect.objectContaining({id: 'w', shaft: 's2', nblades: '13'}),
    ])
})

test('из свойств опоры и двойным щелчком по строке списка открывает все параметры выбранной опоры', async () => {
    const {user, click} = setup()
    await click('fulcrum')
    expect(await screen.findByLabelText('Fo, Гц')).toHaveValue(24.75)
    await click('Параметры…')
    expect(showFulcrumParameters).toHaveBeenLastCalledWith('f2')
    await click('Отмена')
    await click('block')
    await user.click(await screen.findByRole('tab', {name: 'Опоры'}))
    await user.dblClick(screen.getByRole('button', {name: 'Редактировать опору f2'}))
    expect(showFulcrumParameters).toHaveBeenCalledTimes(2)
    expect(showFulcrumParameters).toHaveBeenLastCalledWith('f2')
})

test('изменение Fo само не сохраняет конфигурацию, при записи свойств остаётся лишь в текущем диагнозе', async () => {
    const {click, read} = setup()
    await click('fulcrum')
    fireEvent.change(await screen.findByLabelText('Fo, Гц'), {target: {value: '12.75'}})
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await click('Отмена')
    await click('fulcrum')
    expect(await screen.findByLabelText('Fo, Гц')).toHaveValue(24.75)
    fireEvent.change(screen.getByLabelText('Fo, Гц'), {target: {value: '26.25'}})
    fireEvent.change(screen.getByLabelText('Название опоры f2'), {target: {value: 'Передняя'}})
    await click('Сохранить')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    const saved = await read()
    expect(saved.fulcrums[1]?.name).toBe('Передняя')
    expect(JSON.stringify(saved)).not.toContain('26.25')
    await click('shaft')
    await screen.findByLabelText('Название вала s2')
    await click('Отмена')
    await click('fulcrum')
    expect(await screen.findByLabelText('Fo, Гц')).toHaveValue(26.25)
    await click('Отмена')
    await click('Другая дата')
    expect(await screen.findByLabelText('Fo, Гц')).toHaveValue(0)
})

test('при ошибке нового чтения не даёт править старую карточку из кэша', async () => {
    const notice = vi.spyOn(toast, 'error').mockReturnValue('test')
    queryClient.setQueryData(queryKeys.database.aggregate(12), [unit])
    vi.spyOn(aggregateDraftApi, 'read').mockRejectedValue(Error('Ошибка чтения'))
    const {click} = setup()
    await click('shaft')
    expect(await screen.findByText(/Не удалось загрузить свойства/)).toBeVisible()
    expect(notice).toHaveBeenCalledExactlyOnceWith('Не удалось загрузить свойства объекта.')
    expect(screen.queryByLabelText('Название вала s2')).not.toBeInTheDocument()
})

test.each([
    ['', 24.75],
    ['0', 0],
])('при вводе «%s» в Fo и записи свойств показывает %s Гц', async (value, expected) => {
    const {click} = setup()
    await click('fulcrum')
    fireEvent.change(await screen.findByLabelText('Fo, Гц'), {target: {value}})
    fireEvent.change(screen.getByLabelText('Название опоры f2'), {target: {value: 'Корпус'}})
    await click('Сохранить')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await click('fulcrum')
    expect(await screen.findByLabelText('Fo, Гц')).toHaveValue(expected)
})

test('если в новой конфигурации больше нет детали, сообщает об этом при открытии свойств', async () => {
    const notice = vi.spyOn(toast, 'error').mockReturnValue('test')
    vi.spyOn(aggregateDraftApi, 'read').mockResolvedValue([{...unit, supplements: []}])
    const {click} = setup()
    await click('supplement')
    const message = 'Не удалось найти выбранный объект в текущей конфигурации.'
    expect(await screen.findByText(message)).toBeVisible()
    expect(notice).toHaveBeenCalledExactlyOnceWith(message)
    expect(screen.queryByLabelText('Количество рабочих тел')).not.toBeInTheDocument()
})

test('Переименование блока обновляет архив и последний диагноз только этого агрегата', async () => {
    const {click} = setup()
    const {home} = queryKeys
    const keys = [home.latestDiagnosis(12), home.diagnosisRun(12, 9), home.diagnosisHistory(12)]
    const other = home.diagnosisRun(13, 9)
    for (const key of [...keys, other]) queryClient.setQueryData(key, {})
    await click('block')
    fireEvent.change(await screen.findByLabelText('Название блока'), {
        target: {value: 'Основной насос'},
    })
    await click('Сохранить')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    for (const key of keys) expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(other)?.isInvalidated).toBe(false)
})
