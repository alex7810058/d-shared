import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router'
import {toast} from 'sonner'
import {expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {paths} from '@/shared/config/routes'

import {placementFixture, unitFixture} from '../api/Tests/__fixtures__/equipment'
import {EquipmentSidebar} from './EquipmentSidebar'
import {EquipmentTreeProvider} from './EquipmentTreeProvider'

function setup(
    writeFailure?: Error,
    readFailsOnce = false,
    rejectsBeforeWrite = false,
    previewBlocker?: string,
) {
    const moved = {...unitFixture, placement_id: 14, order_index: 0}
    const neighbor = {...unitFixture, id: 6, unitid: 'ag12', name: 'Сосед', placement_id: 15}
    const stored = [{...moved}, {...neighbor}]
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (input, parse) => {
        switch (input.method) {
            case apiMethods.getList:
                return parse(
                    input.iface === apiIfaces.unitPlacement
                        ? [placementFixture, {...placementFixture, id: 15, name: 'Другой цех'}]
                        : stored.map((unit) => ({...unit})),
                )
            case apiMethods.previewTreeMove:
                return parse({
                    canBuildModernOrderPlan: true,
                    canApplyTreeMove: false,
                    blockers: previewBlocker ? [previewBlocker] : [],
                    sourceSnapshotSha256: 'latest-sha',
                    currentSourcePlacementId: 14,
                    destinationPlacementId: 15,
                    sourceOrderBefore: [5],
                    destinationOrderBefore: [6],
                    sourceOrderAfter: [],
                    destinationOrderAfter: [5, 6],
                })
            case apiMethods.applyTreeMove:
                if (rejectsBeforeWrite) throw writeFailure
                stored[0] = {...moved, placement_id: 15}
                stored[1] = {...neighbor, order_index: 1}
                if (writeFailure) throw writeFailure
                return parse({databaseWritePerformed: true})
            case apiMethods.getOne: {
                if (readFailsOnce) {
                    readFailsOnce = false
                    throw new Error('Сеть недоступна')
                }
                const id = (input.data as {id: number}).id
                return parse({
                    ...stored.find((unit) => unit.id === id),
                    ...(rejectsBeforeWrite && {order_index: null}),
                    lifecycleState: 'active',
                })
            }
            default:
                return parse(null)
        }
    })
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}})
    render(
        <QueryClientProvider client={client}>
            <MemoryRouter initialEntries={[paths.database + '?node=unit:5']}>
                <EquipmentTreeProvider>
                    <EquipmentSidebar />
                </EquipmentTreeProvider>
            </MemoryRouter>
        </QueryClientProvider>,
    )
    const calls = (method: string) =>
        request.mock.calls.map(([input]) => input).filter((input) => input.method === method)
    return {calls}
}

async function drop(folderName = 'Раскрыть Другой цех') {
    const row = await screen.findByRole('button', {name: 'ag11 - Агрегат'})
    const folder = screen.getByRole('button', {name: folderName})
    const dataTransfer = {effectAllowed: '', dropEffect: '', setData() {}}
    fireEvent.dragStart(row, {dataTransfer})
    fireEvent.dragOver(folder, {dataTransfer})
    fireEvent.drop(folder, {dataTransfer})
}

async function move(folderName?: string) {
    await drop(folderName)
    return screen.findByRole('dialog', {name: 'Перемещение агрегата'})
}

test('показывает серверный порядок, записывает по подтверждению и перечитывает обе строки', async () => {
    const {calls} = setup()
    const dialog = await move()
    const save = within(dialog).getByRole('button', {name: 'Сохранить'})
    await waitFor(() => expect(save).toBeEnabled())
    expect(within(dialog).getByRole('list')).toHaveTextContent('ag11 - Агрегатag12 - Сосед')
    expect(calls(apiMethods.applyTreeMove)).toHaveLength(0)
    expect(calls(apiMethods.previewTreeMove)[0]?.data).toMatchObject({
        unitId: 5,
        targetPlacementId: 15,
        afterUnitId: null,
        explicitSourceOrderAfter: [],
        explicitDestinationOrderAfter: [5, 6],
    })
    await userEvent.click(save)
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls(apiMethods.applyTreeMove)).toHaveLength(1)
    expect(calls(apiMethods.applyTreeMove)[0]?.data).toMatchObject({
        expectedSourceSnapshotSha256: 'latest-sha',
        confirmAction: 'apply',
    })
    expect(calls(apiMethods.getOne).map((call) => call.data)).toEqual([{id: 5}, {id: 6}])
    expect(screen.getByRole('button', {name: 'Свернуть Другой цех'})).toBeInTheDocument()
})

test('при перестановке соседей до предпросмотра перечитывает дерево и сообщает о конфликте', async () => {
    const {calls} = setup(undefined, false, false, 'TREE_MOVE_08C05_NEIGHBOR_ORDER_CHANGED')
    const warning = vi.spyOn(toast, 'warning')
    await drop()
    await waitFor(() =>
        expect(warning).toHaveBeenCalledWith(
            expect.stringMatching(/Порядок соседних агрегатов изменился/),
        ),
    )
    expect(calls(apiMethods.applyTreeMove)).toHaveLength(0)
    expect(calls(apiMethods.getList).filter((x) => x.iface === apiIfaces.unit)).toHaveLength(3)
})

test('закрывает предпросмотр без записи при отмене', async () => {
    const {calls} = setup()
    const dialog = await move()
    await waitFor(() =>
        expect(within(dialog).getByRole('button', {name: 'Сохранить'})).toBeEnabled(),
    )
    await userEvent.click(within(dialog).getByRole('button', {name: 'Отмена'}))
    expect(calls(apiMethods.applyTreeMove)).toHaveLength(0)
})

test('после тайм-аута записи и сбоя чтения повторяет только контрольное чтение', async () => {
    const {calls} = setup(new Error('TIMEOUT'), true)
    const dialog = await move()
    const save = within(dialog).getByRole('button', {name: 'Сохранить'})
    await waitFor(() => expect(save).toBeEnabled())
    await userEvent.click(save)
    await userEvent.click(await within(dialog).findByRole('button', {name: 'Закрыть'}))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Свернуть Другой цех'})).toBeInTheDocument()
    const verification = await move('Свернуть Другой цех')
    await userEvent.click(within(verification).getByRole('button', {name: 'Проверить снова'}))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls(apiMethods.applyTreeMove)).toHaveLength(1)
    expect(calls(apiMethods.getOne).map((call) => call.data)).toEqual([
        {id: 5},
        {id: 6},
        {id: 5},
        {id: 6},
    ])
})

test('завершает контрольное чтение со старым индексом null после отказа записи', async () => {
    const {calls} = setup(new Error('TREE_MOVE_08C_STALE_SNAPSHOT'), false, true)
    const dialog = await move()
    await userEvent.click(within(dialog).getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls(apiMethods.applyTreeMove)).toHaveLength(1)
    expect(calls(apiMethods.getOne)).toHaveLength(2)
})

test('при отказе по устаревшему плану отличает чужую запись с тем же результатом', async () => {
    setup(new Error('TREE_MOVE_08C_STALE_SNAPSHOT'))
    const warning = vi.spyOn(toast, 'warning')
    const dialog = await move()
    await userEvent.click(within(dialog).getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(warning).toHaveBeenCalledWith(expect.stringMatching(/Дерево изменилось/)),
    )
})

test('показывает конфликт даже при совпадении порядка после контрольного чтения', async () => {
    setup(new Error('TREE_MOVE_08C_READBACK_MISMATCH'))
    const success = vi.spyOn(toast, 'success')
    const warning = vi.spyOn(toast, 'warning')
    const dialog = await move()
    await userEvent.click(within(dialog).getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(success).not.toHaveBeenCalled()
    expect(warning).toHaveBeenCalledWith(
        'Сохранённый порядок агрегатов отличается от запрошенного. Дерево обновлено.',
    )
})
