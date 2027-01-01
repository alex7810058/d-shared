import {act, render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {catalogsRepository} from '@/features/catalog-tree'
import {apiMethods, diezApi, queryClient, queryKeys} from '@/shared/api'

import {ProcessorDialog} from '../ui/defects/ProcessorDialog'
import type {ProcessorChoice} from '../utils/processor-choices'
import {processorGraph, processorRule} from './fixtures/processor-choices'

const graph = () =>
    processorGraph(
        [
            processorRule(68, 'Износ'),
            processorRule(14, 'Износ', 1),
            processorRule(16, 'Скол', 1),
            processorRule(69, 'Скол'),
            {...processorRule(2, 'Дисбаланс', 0, 2), targetClassId: 168},
            processorRule(30, 'Вал без привязки'),
            processorRule(29, 'Муфта', 0, 2),
        ],
        [
            [14, [68, 14]],
            [15, [16, 69]],
            [16, []],
            [624, [29]],
        ],
    )

function setup(data = graph()) {
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 1,
            cid: '_DS_MAIN',
            type: 'diag_state',
            name: 'Основные',
            is_editable_by_user: false,
            description: null,
        },
    ])
    const base = {
        catalog_id: 1,
        order_index: 0,
        path: null,
        ciid: null,
        deleted_at: null,
        parent_id: null,
    }
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([
        {...base, id: 8, name: 'Вал'},
        {...base, id: 9, name: 'Подшипник'},
        {...base, id: 10, parent_id: 9, name: 'Подшипник качения'},
    ])
    vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue(
        [14, 15, 16, 624].map((id) => ({
            ...base,
            id,
            name: id === 16 ? 'Пустая' : 'Карточка ' + id,
            details: null,
            catalog_category_id: 10,
        })),
    )
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method !== apiMethods.getReferenceDefects) throw Error('Лишняя операция')
        return parse(data)
    })
    const apply = vi.fn<(choices: ProcessorChoice[]) => void>()
    render(
        <AppProviders>
            <ProcessorDialog apply={apply} close={() => {}} />
        </AppProviders>,
    )
    return {apply, request, user: userEvent.setup()}
}
afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})

test('одноимённые правила раздельны, передаются в порядке выбора вместе с правилами без карточек', async () => {
    const {user, request, apply} = setup()
    await user.click(await screen.findByRole('checkbox', {name: /Износ.*№14.*элемент 2/i}))
    await user.click(screen.getByRole('checkbox', {name: /Износ.*№68.*элемент 1/i}))
    expect(screen.getByRole('checkbox', {name: /Пустая.*без правила/i})).toBeDisabled()
    for (const id of [16, 69, 2, 30, 29])
        await user.click(screen.getByRole('checkbox', {name: new RegExp('правило №' + id + '\\b')}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(apply).toHaveBeenCalledWith(
        [14, 68, 16, 69, 2, 30, 29].map((sourceId, i) =>
            expect.objectContaining({
                sourceId,
                catalogItemId: [14, 14, 15, 15, undefined, undefined, 624][i],
            }),
        ),
    )
    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0]![0].data).toEqual({includeBindings: true, limit: 10000})
})
test('при удалении и повторном создании одноимённого правила нет автоподстановки', async () => {
    const data = graph()
    const {user, apply} = setup(data)
    await user.click(await screen.findByRole('checkbox', {name: /№68/}))
    data.semanticSha256 = 'C'.repeat(64)
    data.states[0]!.sourceId = 999
    data.cardRules[0]!.sourceIds[0] = 999
    await act(() => queryClient.invalidateQueries({queryKey: queryKeys.catalogs.processorChoices}))
    expect(await screen.findByRole('checkbox', {name: /№999/})).not.toBeChecked()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    expect(apply).not.toHaveBeenCalled()
})

test('пропавшая карточка не превращает выбранное правило в вариант без карточки', async () => {
    const {user, apply} = setup()
    await user.click(await screen.findByRole('checkbox', {name: /правило №68/}))
    vi.mocked(catalogsRepository.getItemsByCatalogs).mockResolvedValue([])
    await act(() =>
        queryClient.invalidateQueries({queryKey: queryKeys.catalogs.itemsByCatalogs([1])}),
    )
    const stale = await screen.findByRole('checkbox', {name: /правило №68.*устарело/})
    expect(stale).toBeChecked()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
    await user.click(stale)
    expect(screen.queryByRole('checkbox', {name: /правило №68/})).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', {name: /правило №14/})).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', {name: /Дисбаланс/})).not.toBeChecked()
    expect(apply).not.toHaveBeenCalled()
})

test('порядок выбора сохраняется при фильтрации и добавлении всей открытой категории', async () => {
    const {user, apply} = setup()
    await user.click(await screen.findByRole('checkbox', {name: /правило №69/}))
    await user.click(screen.getByRole('button', {name: 'Вал'}))
    expect(screen.queryByRole('checkbox', {name: /правило №69/})).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', {name: 'Добавить все'}))
    expect(screen.getByRole('checkbox', {name: /Дисбаланс/})).toBeChecked()
    await user.click(screen.getByRole('checkbox', {name: 'Все'}))
    await user.click(screen.getByRole('checkbox', {name: /правило №14/}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(apply.mock.calls[0]![0].map((row) => row.sourceId)).toEqual([69, 2, 14])
})

test('при неполном списке не подставляет карточки вместо правил', async () => {
    const data = graph()
    data.totalCount++
    setup(data)
    expect(await screen.findByRole('alert')).toHaveTextContent('Не удалось загрузить')
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeDisabled()
})
