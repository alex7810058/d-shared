import {QueryClientProvider} from '@tanstack/react-query'
import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi, queryClient, queryKeys, ApiResponseError} from '@/shared/api'

import {JournalTab} from '../index'

const time = '2026-12-28T07:30:00Z'
const entry = {
    id: '9007199254740993',
    version: 2,
    text: 'Осмотр насоса',
    createdBy: 'Оператор',
    createdAt: time,
    authorId: 2,
    authorName: 'Диагност',
    changedAt: time,
    source: 'note',
    action: 'edit',
    repairs: [],
    deleted: false,
}
const view = (uid: number) => (
    <QueryClientProvider client={queryClient}>
        <JournalTab key={uid} uid={uid} />
    </QueryClientProvider>
)
const click = (name: string) => fireEvent.click(screen.getByRole('button', {name}))
afterEach(() => {
    cleanup()
    queryClient.clear()
    vi.restoreAllMocks()
})

test('лента, история и сохранение правки привязаны к выбранному агрегату и версии', async () => {
    const user = userEvent.setup()
    const warn = vi.spyOn(toast, 'error').mockReturnValue(0)
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async ({method, data}, parse) => {
            const {uid} = data as {uid: number}
            if (method === apiMethods.getUnitJournalHistory)
                return parse({
                    uid,
                    id: entry.id,
                    items: [
                        entry,
                        {...entry, version: 1, action: 'create', text: 'Исходный текст'},
                    ],
                    next: null,
                })
            if (method === apiMethods.changeUnitJournalEntry)
                throw new ApiResponseError('Запись изменилась')
            return parse({uid, items: uid === 8 ? [entry] : [], next: null})
        })
    const {rerender} = render(view(8))
    await screen.findByText(entry.text)
    click('История изменений')
    expect(await within(screen.getByRole('dialog')).findByText('Исходный текст')).toBeVisible()
    await user.keyboard('{Escape}')
    click('Редактировать запись')
    fireEvent.change(screen.getByRole('textbox'), {target: {value: 'Проверено'}})
    click('Сохранить')
    await waitFor(() => expect(warn).toHaveBeenCalledWith('Запись изменилась'))
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            method: apiMethods.changeUnitJournalEntry,
            data: {uid: 8, id: entry.id, version: 2, action: 'edit', text: 'Проверено'},
        }),
        expect.any(Function),
    )
    expect(screen.getByRole('textbox')).toHaveValue('Проверено')
    rerender(view(9))
    expect(await screen.findByText('В журнале пока нет записей')).toBeVisible()
    expect(screen.queryByRole('dialog')).toBeNull()
})

test('ремонт меняет только выбранные блоки, показывает границу прогноза и обновляет кэш', async () => {
    const source = {
        uid: 8,
        firstDiagnosisDate: null,
        lastRepairDate: '2026-04-04',
        blocks: [
            {blockId: 'a', blockName: 'Двигатель', repairDate: null},
            {blockId: 'b', blockName: 'Насос', repairDate: '2026-04-04'},
        ],
    }
    const result = {
        ...source,
        blocks: [{...source.blocks[0], repairDate: '2026-02-02'}, source.blocks[1]],
    }
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
        if (method === apiMethods.getBlockRepairDates) return parse(source)
        if (method === apiMethods.recordJournalRepair) return parse(result)
        return parse({uid: 8, items: [], next: null})
    })
    render(view(8))
    click('Добавить ремонт')
    const day = await screen.findByLabelText('Дата ремонта')
    fireEvent.change(day, {target: {value: '0001-01-01'}})
    expect(screen.queryByText(/для прогноза после/)).toBeNull()
    fireEvent.change(day, {target: {value: '10000-01-10'}})
    expect(screen.queryByText(/для прогноза после/)).toBeNull()
    fireEvent.change(day, {target: {value: '2026-02-02'}})
    expect(await screen.findByText(/замените более позднюю/)).toBeVisible()
    fireEvent.click(screen.getByRole('checkbox', {name: /Насос/}))
    expect(screen.queryByText(/замените более позднюю/)).toBeNull()
    expect(screen.getByText(/для прогноза после/)).toHaveTextContent('04.04.2026')
    fireEvent.change(screen.getByRole('textbox'), {target: {value: 'Заменили подшипник'}})
    click('Сохранить')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            method: apiMethods.recordJournalRepair,
            data: expect.objectContaining({
                uid: 8,
                selected: ['a'],
                blocks: [
                    {blockId: 'a', expectedRepairDate: null, repairDate: '2026-02-02'},
                    {blockId: 'b', expectedRepairDate: '2026-04-04', repairDate: '2026-04-04'},
                ],
            }),
        }),
        expect.any(Function),
    )
    expect(queryClient.getQueryData(queryKeys.forecasts.blockRepairs(8))).toEqual(result)
})
test('сохранение во время начальной загрузки отменяет устаревшее чтение', async () => {
    let resolve!: (value: unknown) => void
    const initial = new Promise<unknown>((done) => {
        resolve = done
    })
    let reads = 0
    vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
        if (method === apiMethods.changeUnitJournalEntry) return parse({id: entry.id, version: 1})
        reads += 1
        if (reads === 1) return parse(await initial)
        return parse({uid: 8, items: [entry], next: null})
    })
    render(view(8))
    click('Добавить запись')
    fireEvent.change(screen.getByRole('textbox'), {target: {value: entry.text}})
    click('Сохранить')
    await waitFor(() => expect(reads).toBe(2))
    resolve({uid: 8, items: [], next: null})
    expect(await screen.findByText(entry.text)).toBeVisible()
})

test('запрашивает только видимую страницу и начинает раздел удалённых с начала', async () => {
    const calls: unknown[] = []
    vi.spyOn(diezApi, 'request').mockImplementation(async ({data}, parse) => {
        const {deleted, before} = data as {deleted: boolean; before?: string}
        calls.push([deleted, before])
        return parse({
            uid: 8,
            items: [{...entry, deleted, text: before ? 'Первая запись' : entry.text}],
            next: before || deleted ? null : entry.id,
        })
    })
    render(view(8))
    await screen.findByText(entry.text)
    click('Ранние записи')
    await screen.findByText('Первая запись')
    click('Обновить журнал')
    await waitFor(() => expect(calls).toHaveLength(3))
    await userEvent.setup().click(screen.getByRole('tab', {name: 'Удалённые'}))
    await screen.findByRole('button', {name: 'Восстановить запись'})
    expect(calls).toEqual([
        [false, undefined],
        [false, entry.id],
        [false, entry.id],
        [true, undefined],
    ])
})

test('после ошибки загружает именно пропущенную страницу версий', async () => {
    const cursors: unknown[] = []
    vi.spyOn(diezApi, 'request').mockImplementation(async ({method, data}, parse) => {
        if (method === apiMethods.getUnitJournal) return parse({uid: 8, items: [entry], next: null})
        const {before} = data as {before?: string}
        cursors.push(before)
        if (cursors.length === 2) throw new Error('Нет связи')
        const previous = {...entry, version: 1, action: 'create', text: 'Исходная запись'}
        return parse({
            uid: 8,
            id: entry.id,
            items: [before ? previous : entry],
            next: before ? null : '2',
        })
    })
    render(view(8))
    await screen.findByText(entry.text)
    click('История изменений')
    fireEvent.click(await screen.findByRole('button', {name: 'Ранние версии'}))
    fireEvent.click(await screen.findByRole('button', {name: 'Повторить'}))
    expect(await screen.findByText('Исходная запись')).toBeVisible()
    expect(cursors).toEqual([undefined, '2', '2'])
})
