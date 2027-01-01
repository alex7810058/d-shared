import {render, screen, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {catalogsRepository} from '@/features/catalog-tree'
import {diezApi, apiMethods, queryClient} from '@/shared/api'

import {ProcessorDialog} from '../ui/defects/ProcessorDialog'
import type {ProcessorChoice} from '../utils/processor-choices'
import {processorGraph, processorRule} from './fixtures/processor-choices'

afterEach(() => {
    vi.restoreAllMocks()
    queryClient.clear()
})

function mockRules(names: string[], additional = false, ids = [3, 4]) {
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method !== apiMethods.getReferenceDefects) throw Error('Лишняя операция')
        return parse(
            processorGraph(
                names.map((name, i) => ({...processorRule(30 + i, name), alternative: additional})),
                names.map((_, i) => [ids[i]!, [30 + i]]),
            ),
        )
    })
}

test('при замене разрешает выбрать только один процессор', async () => {
    mockRules(['Первый', 'Второй'])
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 1,
            type: 'diag_state',
            cid: 'TEST_DS_MAIN',
            name: 'Основные',
            description: null,
            is_editable_by_user: true,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([])
    vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue([
        {
            id: 3,
            catalog_id: 1,
            parent_id: null,
            catalog_category_id: null,
            name: 'Первый',
            path: null,
            ciid: null,
            details: null,
            order_index: 0,
            deleted_at: null,
        },
        {
            id: 4,
            catalog_id: 1,
            parent_id: null,
            catalog_category_id: null,
            name: 'Второй',
            path: null,
            ciid: null,
            details: null,
            order_index: 1,
            deleted_at: null,
        },
    ])
    const user = userEvent.setup()
    const apply = vi.fn<(choices: ProcessorChoice[]) => void>()
    render(
        <AppProviders>
            <ProcessorDialog
                mode="replace"
                selectedId={3}
                sourceId={30}
                close={() => {}}
                apply={apply}
            />
        </AppProviders>,
    )
    expect(await screen.findByRole('checkbox', {name: /^Первый ·/})).toBeChecked()
    expect(screen.queryByRole('checkbox', {name: 'Добавить все'})).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', {name: /^Второй ·/}))
    expect(screen.getByRole('checkbox', {name: /^Первый ·/})).not.toBeChecked()
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(apply).toHaveBeenCalledWith([expect.objectContaining({catalogItemId: 4, sourceId: 31})])
})

test('замена восстанавливает дополнительный процессор, категорию и выбор', async () => {
    // В явном наборе дополнительной карточки может использоваться основное правило.
    mockRules(['Процессор'], false)
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 1,
            type: 'diag_state',
            cid: 'TEST_DS_EXTRA',
            name: 'Дополнительные',
            description: null,
            is_editable_by_user: true,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([
        {
            id: 2,
            catalog_id: 1,
            parent_id: null,
            name: 'Группа',
            path: null,
            ciid: null,
            order_index: 0,
            deleted_at: null,
        },
    ])
    const loadItems = vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue([
        {
            id: 3,
            catalog_id: 1,
            parent_id: 2,
            catalog_category_id: null,
            name: 'Процессор',
            path: null,
            ciid: null,
            details: null,
            order_index: 0,
            deleted_at: null,
        },
    ])
    const apply = vi.fn<(choices: ProcessorChoice[]) => void>()
    render(
        <AppProviders>
            <ProcessorDialog selectedId={3} sourceId={30} close={() => {}} apply={apply} />
        </AppProviders>,
    )
    expect(await screen.findByRole('checkbox', {name: /^Процессор ·/})).toBeChecked()
    expect(loadItems).toHaveBeenCalledWith([1])
    expect(screen.getByRole('radio', {name: 'Дополнительные'})).toBeChecked()
    expect(screen.getByRole('button', {name: 'Группа'})).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(apply).toHaveBeenCalledWith([expect.objectContaining({catalogItemId: 3, sourceId: 30})])
})

test('выбор категории и режим всех целевых элементов взаимоисключаются', async () => {
    mockRules(['Дефект опоры', 'Дефект вала'], false, [3, 5])
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 1,
            type: 'diag_state',
            cid: 'TEST_DS_MAIN',
            name: 'Основные',
            description: null,
            is_editable_by_user: true,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([
        {
            id: 2,
            catalog_id: 1,
            parent_id: null,
            name: 'Опора',
            path: null,
            ciid: null,
            order_index: 0,
            deleted_at: null,
        },
        {
            id: 4,
            catalog_id: 1,
            parent_id: null,
            name: 'Вал',
            path: null,
            ciid: null,
            order_index: 1,
            deleted_at: null,
        },
    ])
    vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue([
        {
            id: 3,
            catalog_id: 1,
            parent_id: 2,
            catalog_category_id: null,
            name: 'Дефект опоры',
            path: null,
            ciid: null,
            details: null,
            order_index: 0,
            deleted_at: null,
        },
        {
            id: 5,
            catalog_id: 1,
            parent_id: 4,
            catalog_category_id: null,
            name: 'Дефект вала',
            path: null,
            ciid: null,
            details: null,
            order_index: 1,
            deleted_at: null,
        },
    ])
    const user = userEvent.setup()
    render(
        <AppProviders>
            <ProcessorDialog close={() => {}} apply={() => {}} />
        </AppProviders>,
    )
    expect(await screen.findByRole('checkbox', {name: 'Все'})).toBeChecked()
    expect(await screen.findByText(/^Дефект вала ·/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Опора'}))
    expect(screen.getByRole('checkbox', {name: 'Все'})).not.toBeChecked()
    expect(screen.queryByText(/^Дефект вала ·/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', {name: 'Все'}))
    expect(screen.getByRole('button', {name: 'Опора'})).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText(/^Дефект вала ·/)).toBeInTheDocument()
})

test('браузер открывает выбранный дефект без изменения выбора процессора', async () => {
    mockRules(['Процессор', 'Другой процессор'], true)
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 1,
            type: 'diag_state',
            cid: 'TEST_DS_EXTRA',
            name: 'Дополнительные',
            description: null,
            is_editable_by_user: true,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([
        {
            id: 2,
            catalog_id: 1,
            parent_id: null,
            name: 'Группа',
            path: null,
            ciid: null,
            order_index: 0,
            deleted_at: null,
        },
    ])
    vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue([
        {
            id: 3,
            catalog_id: 1,
            parent_id: 2,
            catalog_category_id: null,
            name: 'Процессор',
            path: null,
            ciid: null,
            details: {targetIndex: '2', associations: [], repairJobsRaw: []},
            order_index: 0,
            deleted_at: null,
        },
        {
            id: 4,
            catalog_id: 1,
            parent_id: 2,
            catalog_category_id: null,
            name: 'Другой процессор',
            path: null,
            ciid: null,
            details: {targetIndex: '3', associations: [], repairJobsRaw: []},
            order_index: 1,
            deleted_at: null,
        },
    ])
    const apply = vi.fn<(choices: ProcessorChoice[]) => void>()
    const user = userEvent.setup()
    render(
        <AppProviders>
            <ProcessorDialog selectedId={3} sourceId={30} close={() => {}} apply={apply} />
        </AppProviders>,
    )
    await screen.findByRole('checkbox', {name: /^Процессор ·/})
    await user.click(screen.getByRole('button', {name: 'Справочник'}))
    const browser = within(screen.getByRole('dialog', {name: 'Браузер дефектов'}))
    expect(browser.getByText('2')).toBeInTheDocument()
    expect(browser.getByRole('textbox', {name: 'Поиск по дефектам'})).toBeInTheDocument()
    const otherDefect = browser.getByRole('button', {name: 'Другой процессор'})
    await user.click(otherDefect)
    expect(browser.getByRole('heading', {name: 'Другой процессор'})).toBeInTheDocument()
    expect(browser.getByText('3')).toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: 'Закрыть справочник'}))
    expect(screen.queryByRole('dialog', {name: 'Браузер дефектов'})).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', {name: /^Процессор ·/})).toBeChecked()
    expect(apply).not.toHaveBeenCalled()
})
