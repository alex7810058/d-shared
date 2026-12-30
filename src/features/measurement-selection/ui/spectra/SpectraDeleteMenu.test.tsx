import {fireEvent, render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {expect, test, vi} from 'vitest'

import {useSpectraSelection} from '../../hooks/useSpectraSelection'
import {SpectraList} from './SpectraList'

function Example({
    scope,
    deletion,
}: {
    scope: 'dates' | 'records'
    deletion?: Parameters<typeof SpectraList>[0]['deletion']
}) {
    const selection = useSpectraSelection(['one', 'two', 'three'])
    return (
        <SpectraList
            name="Данные"
            rows={[
                {key: 'one', label: 'Первая'},
                {key: 'two', label: 'Вторая'},
                {key: 'three', label: 'Третья'},
            ]}
            selection={selection}
            deletionScope={scope}
            deletion={deletion}
        />
    )
}

test('подтверждение использует предварительно полученный план выбранных записей', async () => {
    const user = userEvent.setup()
    const plan = {
        selection: {
            scope: 'records' as const,
            records: [
                {source: 'savedMeasurements' as const, recordKind: 'vector' as const, recordId: 5},
            ],
        },
        plan: {
            contractVersion: 1 as const,
            uid: 3,
            planSha256: 'A'.repeat(64),
            records: [
                {source: 'savedMeasurements' as const, recordKind: 'vector' as const, recordId: 5},
            ],
            databaseWritePerformed: false,
        },
    }
    const prepare = vi
        .fn<NonNullable<Parameters<typeof SpectraList>[0]['deletion']>['prepare']>()
        .mockResolvedValue(plan)
    const apply = vi
        .fn<NonNullable<Parameters<typeof SpectraList>[0]['deletion']>['apply']>()
        .mockResolvedValue(undefined)
    render(<Example scope="records" deletion={{ready: true, busy: false, prepare, apply}} />)
    await user.click(screen.getByRole('checkbox', {name: 'Первая'}))
    await user.click(screen.getByRole('checkbox', {name: 'Вторая'}))
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Первая'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить'}))
    const dialog = await screen.findByRole('dialog')
    const yes = await within(dialog).findByRole('button', {name: 'Да'})
    await vi.waitFor(() => expect(yes).toBeEnabled())
    expect(prepare).toHaveBeenCalledWith(['one', 'two'])
    await user.click(yes)
    expect(apply).toHaveBeenCalledWith(plan)
})

test('при отмене предварительно подготовленный план не применяется', async () => {
    const user = userEvent.setup()
    const plan = {
        selection: {scope: 'dates' as const, periods: ['2026-01-01T10:00:00.000000Z']},
        plan: {
            contractVersion: 1 as const,
            uid: 3,
            planSha256: 'A'.repeat(64),
            records: [
                {source: 'savedMeasurements' as const, recordKind: 'vector' as const, recordId: 5},
            ],
            periods: ['2026-01-01T10:00:00.000000Z'],
            affectedPeriods: [{ts: '2026-01-01T10:00:00.500000Z', recordCount: 1}],
            databaseWritePerformed: false,
        },
    }
    const apply = vi.fn<NonNullable<Parameters<typeof SpectraList>[0]['deletion']>['apply']>()
    render(
        <Example
            scope="dates"
            deletion={{
                ready: true,
                busy: false,
                prepare: vi
                    .fn<NonNullable<Parameters<typeof SpectraList>[0]['deletion']>['prepare']>()
                    .mockResolvedValue(plan),
                apply,
            }}
        />,
    )
    await user.click(screen.getByRole('checkbox', {name: 'Первая'}))
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Первая'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить'}))
    const dialog = await screen.findByRole('dialog')
    await vi.waitFor(() => expect(within(dialog).getByRole('button', {name: 'Да'})).toBeEnabled())
    expect(within(dialog).getByText(/01\.01\.2026 10:00:00\.5/)).toBeVisible()
    await user.click(within(dialog).getByRole('button', {name: 'Нет'}))
    expect(apply).not.toHaveBeenCalled()
})

test('ПКМ по выбранной дате сохраняет выбор, подтверждение удаления отключено', async () => {
    const user = userEvent.setup()
    render(<Example scope="dates" />)
    await user.click(screen.getByRole('checkbox', {name: 'Первая'}))
    await user.click(screen.getByRole('checkbox', {name: 'Вторая'}))
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Первая'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить'}))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Удалить ВСЕ выделенные спектры')).toBeVisible()
    expect(within(dialog).getByRole('button', {name: 'Да'})).toBeDisabled()
    await user.click(within(dialog).getByRole('button', {name: 'Нет'}))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', {name: 'Первая'})).toBeChecked()
    expect(screen.getByRole('checkbox', {name: 'Вторая'})).toBeChecked()
})

test.each([{ctrlKey: true}, {shiftKey: true}])(
    'ПКМ по невыбранному измерению выбирает его: %o',
    async (modifiers) => {
        const user = userEvent.setup()
        render(<Example scope="records" />)
        await user.click(screen.getByRole('checkbox', {name: 'Первая'}))
        fireEvent.contextMenu(screen.getByText('Третья'), modifiers)
        await user.click(await screen.findByRole('menuitem', {name: 'Удалить'}))
        const dialog = await screen.findByRole('dialog')
        expect(within(dialog).getByText(/Удалить Третья/)).toBeVisible()
        await user.click(within(dialog).getByRole('button', {name: 'Нет'}))
        expect(screen.getByRole('button', {name: 'Третья'})).toHaveFocus()
        expect(screen.getByRole('checkbox', {name: 'Третья'})).toBeChecked()
        expect(screen.getByRole('checkbox', {name: 'Первая'})).not.toBeChecked()
    },
)

test('клавиатура открывает меню и после отмены возвращает фокус', async () => {
    const user = userEvent.setup()
    render(<Example scope="dates" />)
    const row = screen.getByRole('checkbox', {name: 'Первая'})
    const item = row.closest('li')!
    vi.spyOn(item, 'getBoundingClientRect').mockReturnValue({left: 80, bottom: 120} as DOMRect)
    let position: number[] = []
    item.addEventListener('contextmenu', (event) => {
        position = [event.clientX, event.clientY]
    })
    row.focus()
    fireEvent.keyDown(row, {key: 'F10', shiftKey: true})
    expect(position).toEqual([80, 120])
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить'}))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', {name: 'Нет'}))
    expect(row).toHaveFocus()
})

test('после подтверждения нельзя отменить операцию во время предварительной проверки', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    const pending = new Promise<void>((resolve) => {
        finish = resolve
    })
    const draft = {
        selection: {
            scope: 'records' as const,
            records: [
                {source: 'savedMeasurements' as const, recordKind: 'vector' as const, recordId: 5},
            ],
        },
        plan: {
            contractVersion: 1 as const,
            uid: 3,
            planSha256: 'A'.repeat(64),
            records: [
                {source: 'savedMeasurements' as const, recordKind: 'vector' as const, recordId: 5},
            ],
            databaseWritePerformed: false,
        },
    }
    const apply = vi
        .fn<NonNullable<Parameters<typeof SpectraList>[0]['deletion']>['apply']>()
        .mockReturnValue(pending)
    const prepare = vi
        .fn<NonNullable<Parameters<typeof SpectraList>[0]['deletion']>['prepare']>()
        .mockResolvedValue(draft)
    render(<Example scope="records" deletion={{ready: true, busy: false, prepare, apply}} />)
    fireEvent.contextMenu(screen.getByRole('button', {name: 'Первая'}))
    await user.click(await screen.findByRole('menuitem', {name: 'Удалить'}))
    const dialog = await screen.findByRole('dialog')
    const yes = within(dialog).getByRole('button', {name: 'Да'})
    await vi.waitFor(() => expect(yes).toBeEnabled())
    await user.click(yes)
    expect(within(dialog).getByRole('button', {name: 'Нет'})).toBeDisabled()
    await user.keyboard('{Escape}')
    expect(screen.getByRole('dialog')).toBeVisible()
    expect(apply).toHaveBeenCalledTimes(1)
    finish()
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
})
