import {fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {EquipmentBranch} from '@/features/equipment-tree/ui/EquipmentBranch'
import {diezApi, queryClient} from '@/shared/api'

import {AggregateEditorActivityProvider, useAggregateEditorActivity} from '../model/editor-activity'
import {AggregateContextActions} from '../ui/actions/AggregateContextActions'
import {AggregatePlacementActions} from '../ui/actions/AggregatePlacementActions'
import {AggregateClipboardProvider} from '../ui/AggregateClipboardProvider'

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})

function Protection() {
    const activity = useAggregateEditorActivity()
    return <button onClick={() => activity.setProtected(true)}>Изменить черновик</button>
}
function setup() {
    render(
        <AppProviders>
            <MemoryRouter>
                <AggregateEditorActivityProvider>
                    <AggregateClipboardProvider>
                        <Protection />
                        <EquipmentBranch
                            nodes={[
                                ...[12, 13].map((id) => ({
                                    id: `unit:${id}`,
                                    sourceId: String(id),
                                    name: `Насос ${id}`,
                                    kind: 'unit' as const,
                                    order: 0,
                                    parentId: null,
                                    children: [],
                                })),
                                {
                                    id: 'placement:2',
                                    sourceId: '2',
                                    name: 'Цех',
                                    kind: 'placement',
                                    parentId: null,
                                    order: 0,
                                    children: [],
                                },
                            ]}
                            selectedId="unit:12"
                            expanded={new Set()}
                            searching={false}
                            onSelect={() => {}}
                            onToggle={() => {}}
                            renderUnitActions={(id) => <AggregateContextActions id={id} />}
                            renderPlacementActions={(id) => <AggregatePlacementActions id={id} />}
                        />
                    </AggregateClipboardProvider>
                </AggregateEditorActivityProvider>
            </MemoryRouter>
        </AppProviders>,
    )
    return userEvent.setup()
}
async function openMenu(name = 'Насос 13') {
    fireEvent.contextMenu(screen.getByRole('button', {name}))
    return screen.findByRole('menu')
}

function properties() {
    return {
        contractVersion: 3,
        id: 13,
        name: 'Насос 13',
        unitid: 'P13',
        isVertical: false,
        propertiesPersisted: true,
        rawMaxInspectIntervalDays: 0,
        properties: {
            templateName: 'STD',
            masterShaftNo: null,
            maxInspectIntervalDays: 100,
            monitoring: false,
            reportId: -1,
            sourceTemplateUnitId: null,
        },
        availableMasterShafts: [],
        warnings: [],
    }
}

test('показывает свойства агрегата под курсором и неизвестные значения без записи', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (args, parse) =>
            parse(args.method === 'getOne' ? {id: 13, tcatalog: 'STD'} : properties()),
        )
    const user = setup()
    await openMenu()
    await user.click(screen.getByRole('menuitem', {name: 'Свойства'}))
    const unitId = await screen.findByLabelText('Идентификатор')
    expect(unitId).toHaveValue('P13')
    expect(unitId).not.toHaveAttribute('readonly')
    expect(screen.getByLabelText('Эталон')).toHaveValue('STD')
    expect(screen.getByRole('combobox', {name: 'Задающий вал'})).toHaveTextContent('Не выбран')
    expect(screen.getByDisplayValue('0')).toBeInTheDocument()
    expect(screen.getByLabelText('Вертикальный агрегат')).not.toBeChecked()
    expect(screen.getByRole('checkbox', {name: 'Мониторинг'})).not.toBeChecked()
    expect(
        request.mock.calls.every(([args]) => ['getProperties', 'getOne'].includes(args.method)),
    ).toBe(true)
})

test('отмена ничего не записывает; подтверждение мягко удаляет именно агрегат под курсором', async () => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (args, parse) => parse(args.data))
    const user = setup()
    await openMenu()
    await user.click(screen.getByRole('menuitem', {name: 'Удалить'}))
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Агрегат будет удалён.')
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(request).not.toHaveBeenCalled()
    await openMenu()
    await user.click(screen.getByRole('menuitem', {name: 'Удалить'}))
    await user.click(screen.getByRole('button', {name: 'Подтвердить удаление'}))
    await waitFor(() =>
        expect(request).toHaveBeenCalledWith(
            expect.objectContaining({
                iface: 'unit',
                method: 'update',
                data: {id: 13, deleted_at: expect.any(String)},
            }),
            expect.any(Function),
        ),
    )
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})

test('при ошибке удаления сохраняет диалог и показывает ошибку', async () => {
    vi.spyOn(diezApi, 'request').mockRejectedValue(new Error('offline'))
    const user = setup()
    await openMenu()
    await user.click(screen.getByRole('menuitem', {name: 'Удалить'}))
    await user.click(screen.getByRole('button', {name: 'Подтвердить удаление'}))
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось удалить агрегат')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
})

test('черновик блокирует удаление, свойства остаются доступны', async () => {
    const user = setup()
    await user.click(screen.getByRole('button', {name: 'Изменить черновик'}))
    await openMenu()
    expect(screen.getByRole('menuitem', {name: 'Удалить'})).toHaveAttribute('data-disabled')
    expect(screen.getByRole('menuitem', {name: 'Копировать'})).toHaveAttribute('data-disabled')
    expect(screen.getByRole('menuitem', {name: 'Свойства'})).not.toHaveAttribute('data-disabled')
})

test('ошибка загрузки свойств допускает повторное чтение без записи', async () => {
    vi.spyOn(diezApi, 'request')
        .mockRejectedValueOnce(new Error('offline'))
        .mockImplementation(async (_args, parse) =>
            parse({...properties(), name: 'Повторно загружен'}),
        )
    const user = setup()
    await openMenu()
    await user.click(screen.getByRole('menuitem', {name: 'Свойства'}))
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить')
    await user.click(screen.getByRole('button', {name: 'Повторить загрузку'}))
    expect(await screen.findByDisplayValue('Повторно загружен')).toBeInTheDocument()
})
