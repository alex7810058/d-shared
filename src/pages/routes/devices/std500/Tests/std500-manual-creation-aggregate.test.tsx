import {act, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {standardPreviewRepository} from '../../../api/standard-preview-repository'
import {
    openStd500ManualCreation,
    requests,
    respondWith,
    setStoredRoutes,
} from '../../../Tests/editor-flow-fixture'
import {unitWithNumbers} from '../../../Tests/fulcrum-fixture'
import {serverPreviewResponse} from '../../../Tests/server-preview-fixture'

async function openManual(numbers: number[]) {
    const aggregate = {numbers, name: 'Насос', unavailable: false}
    const request = vi.spyOn(diezApi, 'request')
    const original = request.getMockImplementation()!
    request.mockImplementation(async (input, parse) => {
        if (input.method === apiMethods.getList && input.iface === apiIfaces.unit) {
            if (aggregate.unavailable) throw new Error('Конфигурация недоступна')
            return parse([
                {...unitWithNumbers(12, aggregate.numbers), unitid: '1234', name: aggregate.name},
            ])
        }
        return original(input, parse)
    })
    setStoredRoutes([])
    const router = await openStd500ManualCreation()
    return {aggregate, router}
}

const writes = () => requests.filter(({method}) => method === apiMethods.std500RouteSaveRequest)
const generations = () =>
    requests.filter(({method}) => method === apiMethods.std500RouteEditorMutationRequest)

async function applyStandard() {
    await userEvent.click(screen.getByRole('button', {name: 'Стандартный маршрут'}))
    await userEvent.click(await screen.findByRole('button', {name: 'Применить'}))
}

async function addManualSupport() {
    respondWith((route) => ({
        ...route,
        items: serverPreviewResponse(route, [7]).measureRoute.items,
    }))
    await userEvent.click(screen.getByRole('button', {name: 'Добавить маршрут опоры'}))
    const number = screen.getByRole('spinbutton', {name: 'Номер опоры'})
    await userEvent.clear(number)
    await userEvent.type(number, '7')
    await userEvent.click(screen.getByRole('button', {name: 'Добавить'}))
    await screen.findByRole('button', {name: 'Опора 7'})
}

test.each(['имя', 'опоры', 'ошибка чтения'] as const)(
    'первая ручная запись проверяет конфигурацию и сохраняет ручные изменения в редакторе: %s',
    async (change) => {
        const {aggregate, router} = await openManual([1])
        await addManualSupport()
        if (change === 'имя') aggregate.name = 'Другой насос'
        if (change === 'опоры') aggregate.numbers = [2]
        if (change === 'ошибка чтения') aggregate.unavailable = true
        await userEvent.click(screen.getByRole('button', {name: 'Сохранить'}))
        expect(writes()).toHaveLength(0)
        expect(new URLSearchParams(router.state.location.search).get('route')).toBe('-1')
        expect(
            await screen.findAllByText(/конфигураци[яи] агрегата изменил|Конфигурация недоступна/i),
        ).not.toHaveLength(0)
        expect(screen.getByRole('button', {name: 'Опора 7'})).toBeVisible()
    },
    15000,
)

test('смена конфигурации во время генерации оставляет добавленную вручную опору в черновике', async () => {
    const {aggregate} = await openManual([1])
    await addManualSupport()
    const generate = standardPreviewRepository.generate.bind(standardPreviewRepository)
    let release!: () => void
    const pending = new Promise<void>((resolve) => {
        release = resolve
    })
    const preview = vi
        .spyOn(standardPreviewRepository, 'generate')
        .mockImplementation(async (...args) => {
            const response = await generate(...args)
            await pending
            return response
        })
    await applyStandard()
    expect(preview).toHaveBeenCalledOnce()
    aggregate.numbers = [2]
    await act(async () => {
        release()
        await pending
    })
    await screen.findAllByText(/Конфигурация агрегата изменилась/)
    expect(writes()).toHaveLength(0)
    expect(screen.queryByRole('button', {name: 'Опора 7'})).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Опора 1'})).not.toBeInTheDocument()
}, 15000)

test('ручной стандарт исключает фиктивную опору перед запросом к генератору', async () => {
    await openManual([1, 1001])
    await applyStandard()
    await waitFor(() => expect(writes()).toHaveLength(1))
    expect(generations()).toMatchObject([
        {data: {mutation: {fulcrumNumbers: [1], routeKind: 'MAIN'}}},
    ])
}, 15000)

test('ручной стандарт с единственной фиктивной опорой останавливается до генерации', async () => {
    await openManual([1001])
    await applyStandard()
    expect(generations()).toHaveLength(0)
    expect(writes()).toHaveLength(0)
    expect(await screen.findAllByText(/нет реальных опор/)).not.toHaveLength(0)
}, 15000)

test('ручной стандарт отклоняет неполный ответ генератора до записи черновика', async () => {
    await openManual([1, 2])
    // Ответ фикстуры содержит функции только для первой опоры.
    await applyStandard()
    expect(generations()).toHaveLength(1)
    expect(writes()).toHaveLength(0)
    expect(await screen.findAllByText(/состав стандартного маршрута/i)).not.toHaveLength(0)
    expect(screen.queryByRole('button', {name: 'Опора 1'})).not.toBeInTheDocument()
}, 15000)
