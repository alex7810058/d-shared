import {act, cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router'
import {toast} from 'sonner'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import type {CatalogCategory, CatalogItem} from '@/entities/catalog'
import {catalogsRepository} from '@/features/catalog-tree'
import {CatalogsPage} from '@/pages/catalogs'
import {
    ApiResponseError,
    apiIfaces,
    apiMethods,
    diezApi,
    queryClient,
    queryKeys,
} from '@/shared/api'

import {DefectBrowser} from '../ui/defects/DefectBrowser'
import {ProcessorDialog} from '../ui/defects/ProcessorDialog'
import {processorGraph, processorRule} from './fixtures/processor-choices'

afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    queryClient.clear()
})

test('не предлагает пользовательские ДП для старого API', async () => {
    const {user, openEditor, catalogItems} = await openRuleCard('Справочники')
    const original = catalogItems.find((item) => item.ciid === '321')!
    catalogItems.push({
        ...original,
        id: 912,
        ciid: 'user-dp:123',
        name: 'Формула',
        details: {
            contract: 'dies-user-diagnostic-parameter-v1',
            name: 'Формула',
            processorScheme: 1,
        },
    } as CatalogItem)
    const picker = await openParameterPicker(user, await openEditor())
    expect(picker.getByRole('checkbox', {name: 'Осевое биение'})).toBeVisible()
    expect(picker.queryByRole('checkbox', {name: 'Формула'})).toBeNull()
})

test('передаёт в правило расчётный номер и точное имя штатного и пользовательского ДП', async () => {
    const {user, openEditor, writes, catalogItems} = await openRuleCard('Справочники', {
        typedUserParameters: true,
    })
    const original = catalogItems.find((item) => item.ciid === '321')!
    Object.assign(original, {
        name: 'R(Fo／3)',
        details: {sourceName: 'R(Fo/3)', sourceId: 321, processor: {scheme: 5}},
    })
    catalogItems.push({
        ...original,
        id: 912,
        ciid: 'user-dp:123',
        name: 'U(Fo／3)',
        details: {
            contract: 'dies-user-diagnostic-parameter-v1',
            name: 'U(Fo/3)',
            processorScheme: 1,
        },
    } as CatalogItem)
    const editor = await openEditor()
    const picker = await openParameterPicker(user, editor)
    await user.type(picker.getByRole('searchbox'), 'Fo/3')
    await user.click(picker.getByRole('checkbox', {name: 'R(Fo／3)'}))
    await user.click(picker.getByRole('checkbox', {name: 'U(Fo／3)'}))
    await user.click(picker.getByRole('button', {name: 'Добавить (2)'}))
    await user.click(editor.getByRole('button', {name: 'Сохранить правило'}))
    expect(writes()[0]?.data).toMatchObject({
        changes: {
            associations: [
                {
                    locators: [
                        {referenceParameterId: 234},
                        {referenceParameterId: 321, referenceParameterName: 'R(Fo/3)'},
                        {referenceParameterId: 912, referenceParameterName: 'U(Fo/3)'},
                    ],
                },
            ],
        },
    })
})

async function openParameterPicker(
    user: ReturnType<typeof userEvent.setup>,
    group: ReturnType<typeof within>,
) {
    await user.click(await group.findByRole('button', {name: 'Добавить параметры'}))
    return within(await screen.findByRole('dialog', {name: 'Справочник параметров'}))
}

async function addParameters(
    user: ReturnType<typeof userEvent.setup>,
    group: ReturnType<typeof within>,
    ...names: string[]
) {
    const picker = await openParameterPicker(user, group)
    for (const name of names) await user.click(picker.getByRole('checkbox', {name}))
    await user.click(picker.getByRole('button', {name: `Добавить (${names.length})`}))
}

async function addRuleEntries(
    user: ReturnType<typeof userEvent.setup>,
    editor: ReturnType<typeof within>,
    ...names: string[]
) {
    for (const name of names) {
        await user.click(await editor.findByRole('button', {name: `Добавить: ${name}`}))
    }
}

test('показывает сохранённые правила карточки и отдельно обрабатывает пустой набор', async () => {
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 8,
            type: 'diag_state',
            cid: '_DS_MAIN',
            name: 'Основные',
            description: null,
            is_editable_by_user: false,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([])
    const notifyError = vi.spyOn(toast, 'error').mockImplementation(() => '')
    const request = vi.spyOn(diezApi, 'request')
    request.mockImplementation(async (command, parse) => {
        const {catalogItemId} = command.data as {catalogItemId: number}
        const rules =
            catalogItemId === 601
                ? []
                : [
                      {
                          sourceId: 5,
                          name: 'Правило подшипника',
                          writable: true,
                          semanticSha256: 'A'.repeat(64),
                          targetNumber: 0,
                          associations: [
                              {
                                  relationCode: 0,
                                  locators: [
                                      {
                                          referenceParameterName: 'D(2*Fнар)',
                                          logicalFulcrumIndex: 0,
                                          targetNumber: 0,
                                          enabled: true,
                                      },
                                  ],
                              },
                          ],
                          repairJobIds: [29],
                      },
                      {
                          sourceId: 6,
                          name: 'Правило подшипника',
                          associations: [],
                          repairJobIds: [30],
                      },
                  ]
        return parse({
            contractVersion: 1,
            catalogItemId,
            catalogCard: {categoryPath: 'Подшипник/Подшипник качения'},
            linkOrigin: catalogItemId === 601 ? 'none' : 'explicit',
            rules,
            sourceIds: rules.map((rule) => rule.sourceId),
        })
    })
    const confirmed: CatalogItem = {
        id: 602,
        catalog_id: 8,
        parent_id: null,
        catalog_category_id: null,
        name: 'Перекос наружного кольца подшипника',
        path: null,
        ciid: 'defect-602',
        details: {
            sourceId: 5,
            associations: [
                {
                    relationCode: 0,
                    locators: [{referenceParameterName: 'Параметр карточки', enabled: true}],
                },
            ],
        },
        order_index: 0,
        deleted_at: null,
    }
    const unavailable = {
        ...confirmed,
        id: 601,
        name: 'Неравномерный радиальный натяг подшипника',
        details: null,
    }
    const user = userEvent.setup()
    render(
        <AppProviders>
            <DefectBrowser items={[confirmed, unavailable]} selectedId={602} close={() => {}} />
        </AppProviders>,
    )

    const ruleSelect = await screen.findByRole('combobox', {name: 'Связанное правило'})
    expect(screen.queryByRole('cell', {name: 'D(2*Fнар)'})).not.toBeInTheDocument()
    ruleSelect.focus()
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('option', {name: 'Правило подшипника (ID 5)'}))
    expect(await screen.findByRole('cell', {name: 'D(2*Fнар)'})).toBeInTheDocument()
    const targetField = screen.getByText('Номер целевого элемента').parentElement!
    expect(within(targetField).getByText('1')).toBeInTheDocument()
    expect(screen.getByText('Подшипник качения')).toBeInTheDocument()
    expect(screen.getByText('Код').nextElementSibling).toHaveTextContent('defect-602')
    expect(screen.getByText('29')).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Редактировать правило'})).not.toBeInTheDocument()
    expect(request).toHaveBeenCalledWith(
        expect.objectContaining({
            iface: apiIfaces.diaes,
            method: apiMethods.getReferenceDefectCardRules,
            data: {catalogItemId: 602},
        }),
        expect.any(Function),
    )
    ruleSelect.focus()
    await user.keyboard('{Enter}')
    await user.click(await screen.findByRole('option', {name: 'Правило подшипника (ID 6)'}))
    expect(await screen.findByText('30')).toBeInTheDocument()
    expect(screen.queryByText('29')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', {name: `Раскрыть ${confirmed.name}`}))
    await user.click(screen.getByRole('button', {name: 'Параметр карточки'}))
    expect(screen.getByRole('heading', {name: 'Состав группы'})).toBeVisible()
    expect(screen.getByRole('cell', {name: 'Параметр карточки'})).toBeVisible()
    await user.click(screen.getByRole('button', {name: unavailable.name}))
    expect(await screen.findByText('Правила не назначены')).toBeInTheDocument()
    expect(notifyError).not.toHaveBeenCalled()
    expect(screen.queryByText('Нет выбранных диагностических параметров')).not.toBeInTheDocument()
    expect(screen.queryByRole('cell', {name: 'D(2*Fнар)'})).not.toBeInTheDocument()
})

test.each([
    {scenario: 'без данных цели', details: null, targetNumber: 'Не указан'},
    {
        scenario: 'с номером без типа цели',
        details: {targetClassId: 0, targetNumber: 0},
        targetNumber: '0',
    },
])('показывает карточку без правила $scenario', async ({details, targetNumber}) => {
    const item: CatalogItem = {
        id: 602,
        catalog_id: 8,
        name: 'Неравномерный радиальный натяг наружного кольца подшипника на опоре главного вала',
        parent_id: null,
        catalog_category_id: null,
        path: null,
        ciid: null,
        order_index: 0,
        details,
        deleted_at: null,
    }
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 8,
            type: 'diag_state',
            cid: '_DS_MAIN',
            name: 'Основные',
            description: null,
            is_editable_by_user: false,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([])
    vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue([item])
    vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.method === apiMethods.getReferenceDefectCardRules)
            return parse({
                contractVersion: 1,
                catalogItemId: item.id,
                catalogCard: {},
                linkOrigin: 'none',
                revision: 0,
                graphSemanticSha256: 'A'.repeat(64),
                shaParityVerified: true,
                sourceIds: [],
                rules: [],
            })
        throw new Error('Неожиданный запрос к API')
    })
    render(
        <AppProviders>
            <MemoryRouter initialEntries={['/catalogs?tab=defects&node=602']}>
                <CatalogsPage />
            </MemoryRouter>
        </AppProviders>,
    )
    expect(await screen.findByText('Правила не назначены')).toBeVisible()
    const properties = within(screen.getByRole('region', {name: 'Свойства записи справочника'}))
    expect(properties.getByRole('heading', {name: item.name})).toBeVisible()
    expect(properties.getAllByText(item.name)).toHaveLength(1)
    expect(properties.getByText('Название')).toBeVisible()
    const target = within(properties.getByRole('group', {name: 'Целевой элемент'}))
    expect(target.getByText('Тип').nextElementSibling?.textContent).toBe('Не указан')
    expect(target.getByText('Номер').nextElementSibling?.textContent).toBe(targetNumber)
    expect(screen.queryByRole('button', {name: 'Создать комбинацию'})).not.toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Назначить правило'})).not.toBeInTheDocument()
})

test('переключает тип и ищет дефекты, не меняя выбранный процессор', async () => {
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 1,
            type: 'diag_state',
            cid: 'TEST_DS_MAIN',
            name: 'Основные',
            description: null,
            is_editable_by_user: false,
        },
        {
            id: 2,
            type: 'diag_state',
            cid: 'TEST_DS_EXTRA',
            name: 'Дополнительные',
            description: null,
            is_editable_by_user: true,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([
        {
            id: 10,
            catalog_id: 1,
            parent_id: null,
            name: 'Опора',
            path: null,
            ciid: null,
            order_index: 0,
            deleted_at: null,
        },
        {
            id: 20,
            catalog_id: 2,
            parent_id: null,
            name: 'Опора',
            path: null,
            ciid: null,
            order_index: 0,
            deleted_at: null,
        },
    ])
    vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue([])
    const makeItem = (
        id: number,
        catalog_id: number,
        parent_id: number,
        name: string,
    ): CatalogItem => ({
        id,
        catalog_id,
        parent_id,
        name,
        catalog_category_id: null,
        path: null,
        ciid: null,
        details: null,
        order_index: id,
        deleted_at: null,
    })
    const items = [
        makeItem(11, 1, 10, 'Износ'),
        makeItem(12, 1, 10, 'Перекос'),
        makeItem(21, 2, 20, 'Дополнительный дефект'),
    ]
    const user = userEvent.setup()
    render(
        <AppProviders>
            <DefectBrowser items={items} selectedId={11} close={() => {}} />
        </AppProviders>,
    )
    expect(await screen.findByRole('button', {name: 'Износ'})).toBeInTheDocument()
    const search = screen.getByRole('textbox', {name: 'Поиск по дефектам'})
    search.focus()
    await user.keyboard('перекос')
    expect(screen.getByRole('button', {name: 'Перекос'})).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: 'Износ'})).not.toBeInTheDocument()
    await user.clear(search)
    screen.getByRole('tab', {name: 'Дополнительные'}).focus()
    await user.keyboard('{Enter}')
    screen.getByRole('button', {name: 'Опора'}).focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', {name: 'Дополнительный дефект'})).toBeInTheDocument()
    expect(screen.getByRole('heading', {name: 'Износ'})).toBeInTheDocument()
})

test('сортирует категории и правила вместе и показывает состав выбранной группы', async () => {
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 1,
            type: 'diag_state',
            cid: 'TEST_DS_MAIN',
            name: 'Основные',
            description: null,
            is_editable_by_user: false,
        },
        {
            id: 2,
            type: 'diag_param',
            cid: 'PARAM',
            name: 'Параметры',
            description: null,
            is_editable_by_user: false,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([
        {
            id: 10,
            catalog_id: 1,
            parent_id: null,
            name: 'Довесок',
            path: null,
            ciid: null,
            order_index: 0,
            deleted_at: null,
        },
        {
            id: 11,
            catalog_id: 1,
            parent_id: 10,
            name: 'Рабочее колесо',
            path: null,
            ciid: null,
            order_index: 1,
            deleted_at: null,
        },
    ])
    const base: CatalogItem = {
        id: 11,
        catalog_id: 1,
        parent_id: 10,
        catalog_category_id: null,
        name: 'Новое ДС',
        path: null,
        ciid: null,
        details: null,
        order_index: 2,
        deleted_at: null,
    }
    const item: CatalogItem = {
        ...base,
        id: 12,
        parent_id: 11,
        name: 'Процессор',
        order_index: 0,
        details: {
            associations: [
                {
                    relation: 'and',
                    locators: [
                        {
                            referenceParameterCiid: 'DP1',
                            logicalFulcrumIndex: 1,
                            targetIndex: 2,
                            enabled: true,
                            negated: false,
                        },
                        {
                            referenceParameterCiid: 'DP2',
                            logicalFulcrumIndex: 3,
                            targetIndex: 4,
                            enabled: true,
                            negated: false,
                        },
                    ],
                },
            ],
        },
    }
    vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue([
        {...base, id: 31, catalog_id: 2, ciid: 'DP1', name: 'Вибрация'},
        {...base, id: 32, catalog_id: 2, ciid: 'DP2', name: 'Температура'},
    ])
    const user = userEvent.setup()
    render(
        <AppProviders>
            <DefectBrowser items={[base, item]} selectedId={12} close={() => {}} />
        </AppProviders>,
    )
    expect(await screen.findByRole('button', {name: 'Процессор'})).toBeInTheDocument()
    const tree = screen.getByLabelText('Дефекты')
    expect(tree.textContent!.indexOf('Рабочее колесо')).toBeLessThan(
        tree.textContent!.indexOf('Новое ДС'),
    )
    await user.click(screen.getByRole('button', {name: 'Раскрыть Процессор'}))
    await user.click(await screen.findByRole('button', {name: 'Вибрация'}))
    expect(screen.getByRole('heading', {name: 'Состав группы'})).toBeInTheDocument()
    expect(screen.getByRole('cell', {name: 'Температура'})).toBeInTheDocument()
    expect(screen.queryByRole('button', {name: /Добавить|Удалить/})).not.toBeInTheDocument()
})

test('категория с отсутствующим родителем остаётся доступной в дереве и поиске', async () => {
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 1,
            type: 'diag_state',
            cid: 'TEST_DS_MAIN',
            name: 'Основные',
            description: null,
            is_editable_by_user: false,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([
        {
            id: 10,
            catalog_id: 1,
            parent_id: 999,
            name: 'Потерянная группа',
            path: null,
            ciid: null,
            order_index: 0,
            deleted_at: null,
        },
    ])
    vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue([])
    const item: CatalogItem = {
        id: 11,
        catalog_id: 1,
        parent_id: 10,
        catalog_category_id: null,
        name: 'Дефект группы',
        path: null,
        ciid: null,
        details: null,
        order_index: 0,
        deleted_at: null,
    }
    const user = userEvent.setup()
    render(
        <AppProviders>
            <DefectBrowser items={[item]} close={() => {}} />
        </AppProviders>,
    )
    const search = await screen.findByRole('textbox', {name: 'Поиск по дефектам'})
    search.focus()
    await user.keyboard('Дефект группы')
    expect(await screen.findByRole('button', {name: 'Потерянная группа'})).toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Дефект группы'})).toBeInTheDocument()
})

async function openRuleCard(
    entry: string,
    {
        writable = true,
        conflict = false,
        emptyGroups = false,
        twoGroups = false,
        repairBranch = false,
        branchDelete = false,
        createRepair = false,
        repairJobIds = [],
        parameterLoad,
        typedUserParameters,
        refreshPublished,
    }: {
        writable?: boolean
        conflict?: boolean
        emptyGroups?: boolean
        twoGroups?: boolean
        repairBranch?: boolean
        branchDelete?: boolean
        createRepair?: boolean
        repairJobIds?: string[]
        parameterLoad?: Promise<void>
        typedUserParameters?: boolean
        refreshPublished?: boolean
    } = {},
) {
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 8,
            type: 'diag_state',
            cid: '_DS_MAIN',
            name: 'Основные',
            description: null,
            is_editable_by_user: false,
        },
        {
            id: 9,
            type: 'repair_task',
            cid: '_ALL',
            name: 'Ремонтные работы',
            description: null,
            is_editable_by_user: createRepair,
        },
        {
            id: 10,
            type: 'diag_param',
            cid: 'DP',
            name: 'Диагностические параметры',
            description: null,
            is_editable_by_user: false,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue(
        createRepair
            ? [
                  {
                      id: 90,
                      catalog_id: 9,
                      parent_id: null,
                      name: '_ALL',
                      path: '_ALL',
                      ciid: null,
                      order_index: 0,
                      deleted_at: null,
                  },
              ]
            : [],
    )
    let disabled = false
    let savedRepairJobIds = repairJobIds
    const sha = 'A'.repeat(64)
    const locator = {
        ordinal: 1,
        referenceParameterId: 234,
        referenceParameterName: 'Уровень вибрации',
        logicalFulcrumIndex: 0,
        targetNumber: 0,
        enabled: true,
        negated: false,
    }
    let associations = emptyGroups ? [] : [{ordinal: 1, relationCode: 0, locators: [locator]}]
    if (twoGroups)
        associations.push({
            ordinal: 2,
            relationCode: 0,
            locators: [
                {...locator, referenceParameterId: 321, referenceParameterName: 'Осевое биение'},
            ],
        })
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.iface === apiIfaces.catalogItem && command.method === apiMethods.create) {
            if (!command.data || typeof command.data !== 'object')
                throw new Error('Ожидались поля новой работы')
            return parse({
                ...command.data,
                id: 610,
                catalog_category_id: null,
                details: null,
                deleted_at: null,
            })
        }
        if (command.method === apiMethods.getCapabilities)
            return parse({
                methods: {
                    [apiMethods.updateReferenceDefect]: true,
                    [apiMethods.deleteRepairWork]: true,
                    [apiMethods.deleteRepairWorkBranch]: branchDelete,
                    [apiMethods.saveRepairWorkByCode]: true,
                },
            })
        if (command.iface === apiIfaces.catalogItem && command.method === apiMethods.update) {
            const {id, name} = command.data as {id: number; name: string}
            const index = catalogItems.findIndex((row) => row.id === id && row.catalog_id === 9)
            if (index < 0) throw new Error('Работа не найдена')
            catalogItems[index] = {...catalogItems[index]!, name}
            return parse(catalogItems[index])
        }
        if (branchDelete && command.method === apiMethods.deleteRepairWorkBranch) {
            const deletedIds = [603, 606, 607]
            for (const id of deletedIds)
                catalogItems.splice(
                    catalogItems.findIndex((row) => row.id === id),
                    1,
                )
            return parse({
                catalogItemId: 603,
                code: '1',
                deleted: true,
                deletedIds,
                refreshPublished: false,
            })
        }
        if (command.method === apiMethods.deleteRepairWork) {
            const {catalogItemId, expectedCode} = command.data as {
                catalogItemId: number
                expectedCode: string
            }
            const index = catalogItems.findIndex(
                (row) => row.id === catalogItemId && row.ciid === expectedCode,
            )
            if (index < 0) throw new Error('Код работы изменён')
            catalogItems.splice(index, 1)
            return parse({catalogItemId, code: expectedCode, deleted: true})
        }
        if (command.method === apiMethods.getReferenceDefects)
            return parse(
                processorGraph([processorRule(5, 'Справочное правило')], [[602, [5]]], sha),
            )
        if (command.method === apiMethods.getDiagnosticReferenceStateGraph)
            return parse({
                graphJson: JSON.stringify({states: [{targetClassId: 164, associations}]}),
            })
        if (command.method === apiMethods.getReferenceDefectCapabilities)
            return parse({
                updateSupported: true,
                typedUserParametersSupported: typedUserParameters,
                serverWriteEnabled: true,
                updateScope: ['disabled', 'repairJobIds', 'associations'],
            })
        if (command.method === apiMethods.updateReferenceDefect) {
            if (conflict)
                throw new Error(
                    `DIAG_DEFECT_GRAPH_CONFLICT: expected=${sha} actual=${'B'.repeat(64)}`,
                )
            const {changes} = command.data as {
                changes: {
                    disabled?: boolean
                    repairJobIds?: string[]
                    associations?: typeof associations
                }
            }
            if (changes.disabled !== undefined) disabled = changes.disabled
            if (changes.repairJobIds !== undefined) savedRepairJobIds = changes.repairJobIds
            if (changes.associations !== undefined) associations = changes.associations
            return parse({refreshPublished})
        }
        const rule = {
            sourceId: 5,
            name: 'Справочное правило',
            disabled,
            associations,
            repairJobIds: savedRepairJobIds,
        }
        if (command.method === apiMethods.getReferenceDefectCardRules)
            return parse({
                contractVersion: 1,
                catalogItemId: 602,
                catalogCard: {},
                linkOrigin: 'legacy-single',
                sourceIds: [rule.sourceId],
                rules: [rule],
                shaParityVerified: true,
                graphSemanticSha256: sha,
            })
        return parse({
            catalogItemId: 602,
            catalogDetailsVerified: true,
            sourceId: rule.sourceId,
            writable,
            semanticSha256: sha,
        })
    })
    const item: CatalogItem = {
        id: 602,
        catalog_id: 8,
        name: 'Справочное правило',
        parent_id: null,
        catalog_category_id: null,
        path: null,
        ciid: null,
        details: null,
        order_index: 0,
        deleted_at: null,
    }
    const repair = {
        ...item,
        id: 603,
        catalog_id: 9,
        ciid: repairBranch ? '1' : 'RJ-1',
        name: 'Осмотр опоры',
    }
    const childRepairs = repairBranch
        ? [
              {...repair, id: 606, ciid: '1.1', name: '1.1. Проверка крепления'},
              {...repair, id: 607, ciid: '1.2', name: 'Замер зазора'},
          ]
        : []
    const parameter = {
        ...item,
        id: 604,
        catalog_id: 10,
        ciid: '321',
        name: 'Осевое биение',
        details: {processor: {scheme: 4}, targetEntryNumber: '4'},
    }
    const otherParameter = {
        ...parameter,
        id: 605,
        ciid: '322',
        name: 'Уровень вибрации опоры',
        details: {processor: {scheme: 4}, targetEntryNumber: '3'},
    }
    const catalogItems = [item, repair, ...childRepairs, parameter, otherParameter]
    vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockImplementation(async (ids) => {
        if (ids.includes(parameter.catalog_id)) await parameterLoad
        return catalogItems.filter((row) => ids.includes(row.catalog_id))
    })
    const user = userEvent.setup()
    render(
        <AppProviders>
            {entry === 'Справочники' ? (
                <MemoryRouter initialEntries={['/catalogs?tab=defects&node=602']}>
                    <CatalogsPage />
                </MemoryRouter>
            ) : (
                <ProcessorDialog
                    selectedId={item.id}
                    sourceId={5}
                    close={() => {}}
                    apply={() => {}}
                />
            )}
        </AppProviders>,
    )
    if (entry === 'Рабочая база') {
        await screen.findByRole('checkbox', {name: /^Справочное правило ·/})
        await user.click(await screen.findByRole('button', {name: 'Справочник'}))
    }
    return {
        user,
        item,
        sha,
        locator,
        catalogItems,
        request,
        writes: () =>
            request.mock.calls
                .map(([command]) => command)
                .filter(({method}) => method === apiMethods.updateReferenceDefect),
        openWorksEditor: async () => {
            await user.click(
                await screen.findByRole('button', {name: 'Редактировать ремонтные работы'}),
            )
            return within(screen.getByRole('form', {name: 'Редактирование ремонтных работ'}))
        },
        openEditor: async () => {
            await user.click(await screen.findByRole('button', {name: 'Редактировать правило'}))
            return within(screen.getByRole('form', {name: 'Редактирование правила'}))
        },
    }
}

test('не добавляет параметр дважды при двойном нажатии во время закрытия окна', async () => {
    const {user, openEditor} = await openRuleCard('Справочники')
    const editor = await openEditor()
    // В jsdom нет CSS-анимаций. Удерживаем окно в DOM до конца анимации Radix.
    const getStyle = window.getComputedStyle.bind(window)
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
        const style = getStyle(element, pseudo)
        if (element.getAttribute('data-slot') === 'dialog-content')
            Object.defineProperty(style, 'animationName', {
                configurable: true,
                get: () => (element.getAttribute('data-state') === 'open' ? 'enter' : 'exit'),
            })
        return style
    })
    const picker = await openParameterPicker(user, editor)
    await user.click(picker.getByRole('checkbox', {name: 'Осевое биение'}))
    const add = picker.getByRole('button', {name: 'Добавить (1)'})
    await user.click(add)
    expect(add.closest('[role=dialog]')).toHaveAttribute('data-state', 'closed')
    await user.click(add)
    expect(
        editor.getAllByRole('spinbutton', {name: 'Опора: Осевое биение', hidden: true}),
    ).toHaveLength(1)
})

test('после сохранения правила предупреждает, если сервер расчёта не получил уведомление', async () => {
    const warning = vi.spyOn(toast, 'warning')
    const success = vi.spyOn(toast, 'success')
    const {user, openEditor, writes} = await openRuleCard('Справочники', {refreshPublished: false})
    const editor = await openEditor()
    await user.click(editor.getByRole('checkbox', {name: 'Правило активно'}))
    await user.click(editor.getByRole('button', {name: 'Сохранить правило'}))
    expect(await screen.findByText('Отключён')).toBeInTheDocument()
    expect(writes()).toHaveLength(1)
    expect(success).toHaveBeenCalledWith('Правило сохранено')
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('сервер расчёта'))
})

async function openRepairTree(
    user: ReturnType<typeof userEvent.setup>,
    editor: ReturnType<typeof within>,
) {
    await user.click(editor.getByRole('button', {name: 'Добавить ремонтные работы'}))
    return within(await screen.findByRole('dialog', {name: 'Выберите ремонтные работы'}))
}

async function addRepairs(
    user: ReturnType<typeof userEvent.setup>,
    editor: ReturnType<typeof within>,
    ...codes: string[]
) {
    const tree = await openRepairTree(user, editor)
    for (const code of codes)
        await user.click(await tree.findByRole('checkbox', {name: `Отметить ${code}`}))
    await user.click(tree.getByRole('button', {name: 'Добавить'}))
}

async function removeAssignments(
    user: ReturnType<typeof userEvent.setup>,
    editor: ReturnType<typeof within>,
    ...codes: string[]
) {
    for (const code of codes)
        await user.click(editor.getByRole('checkbox', {name: `Выбрать работу ${code}`}))
    const remove = editor.getByRole('button', {name: 'Снять выбранные назначения'})
    await user.click(remove)
    await user.click(await screen.findByRole('button', {name: 'Да'}))
    return remove
}

describe.each(['Рабочая база', 'Справочники'])('%s — редактор справочного правила', (entry) => {
    test('отмена и Escape закрывают только справочник параметров без изменения правила', async () => {
        const {user, openEditor, writes} = await openRuleCard(entry)
        const editor = await openEditor()
        const trigger = await editor.findByRole('button', {name: 'Добавить параметры'})
        for (const cancel of ['Отмена', 'Escape']) {
            const picker = await openParameterPicker(user, editor)
            expect(picker.getByRole('searchbox')).toHaveFocus()
            expect(picker.getByRole('button', {name: 'Добавить (0)'})).toBeDisabled()
            expect(picker.getByRole('spinbutton', {name: 'Опора'})).toHaveValue(1)
            expect(picker.getByRole('spinbutton', {name: 'Элемент'})).toHaveValue(1)
            expect(picker.getByRole('checkbox', {name: 'NOT'})).not.toBeChecked()
            await user.click(picker.getByRole('checkbox', {name: 'Осевое биение'}))
            await user.click(picker.getByRole('checkbox', {name: 'NOT'}))
            if (cancel === 'Escape') await user.keyboard('{Escape}')
            else await user.click(picker.getByRole('button', {name: cancel}))
            await waitFor(() => expect(trigger).toHaveFocus())
            expect(editor.getByRole('button', {name: 'Сохранить правило'})).toBeDisabled()
            expect(editor.queryByText('Осевое биение')).toBeNull()
            expect(writes()).toHaveLength(0)
        }
    })

    test('добавляет в выбранную группу в порядке отметки и сохраняет раздельные правки', async () => {
        const {user, openEditor, writes, locator} = await openRuleCard(entry)
        const editor = await openEditor()
        await user.click(
            editor.getByRole('button', {name: 'Добавить группу диагностических параметров'}),
        )
        const group = within(editor.getByRole('region', {name: 'Группа 2'}))
        const picker = await openParameterPicker(user, group)
        expect(picker.getByText('Группа 2')).toBeVisible()
        const first = 'Уровень вибрации опоры'
        const second = 'Осевое биение'
        await user.click(picker.getByRole('checkbox', {name: first}))
        await user.type(picker.getByRole('searchbox'), 'осевое{Enter}')
        expect(picker.queryByRole('checkbox', {name: first})).toBeNull()
        await user.click(picker.getByRole('checkbox', {name: second}))
        expect(picker.getByText('Выбрано: 2')).toBeVisible()
        await user.click(picker.getByRole('button', {name: 'Сбросить фильтры'}))
        expect(picker.getByRole('checkbox', {name: first})).toBeChecked()
        const support = picker.getByRole('spinbutton', {name: 'Опора'})
        fireEvent.change(support, {target: {value: '41'}})
        const add = picker.getByRole('button', {name: 'Добавить (2)'})
        const warning = vi.spyOn(toast, 'warning')
        await user.click(add)
        await waitFor(() =>
            expect(warning).toHaveBeenCalledWith('Введите целый номер опоры от 1 до 40.'),
        )
        fireEvent.change(support, {target: {value: '2'}})
        fireEvent.change(picker.getByRole('spinbutton', {name: 'Элемент'}), {target: {value: '3'}})
        await user.click(picker.getByRole('checkbox', {name: 'NOT'}))
        await user.click(add)
        expect(writes()).toHaveLength(0)
        expect(group.getByRole('spinbutton', {name: `Элемент: ${second}`})).toHaveValue(3)
        fireEvent.change(group.getByRole('spinbutton', {name: `Элемент: ${second}`}), {
            target: {value: '4'},
        })
        await user.click(group.getByRole('checkbox', {name: `Отрицание: ${second}`}))
        await user.click(editor.getByRole('button', {name: 'Сохранить правило'}))
        expect(writes()).toHaveLength(1)
        expect(writes()[0]?.data).toMatchObject({
            changes: {
                associations: [
                    {locators: [locator]},
                    {
                        locators: [
                            {
                                ...locator,
                                referenceParameterName: first,
                                referenceParameterId: 322,
                                logicalFulcrumIndex: 1,
                                targetNumber: 2,
                                negated: true,
                            },
                            {
                                ...locator,
                                ordinal: 2,
                                referenceParameterName: second,
                                referenceParameterId: 321,
                                logicalFulcrumIndex: 1,
                                targetNumber: 3,
                            },
                        ],
                    },
                ],
            },
        })
    })

    test('после сохранения группы находит параметр по цели правила и собственной цели', async () => {
        const {user, openEditor} = await openRuleCard(entry)
        const editor = await openEditor()
        await addParameters(user, editor, 'Осевое биение')
        await user.click(editor.getByRole('button', {name: 'Сохранить правило'}))
        const saved = await openParameterPicker(user, await openEditor())
        for (const name of ['Муфта', 'Вал']) {
            await user.click(saved.getByRole('combobox', {name: 'Целевой элемент'}))
            const option = await screen.findByRole('option', {name})
            option.focus()
            await user.keyboard('{Enter}')
            expect(saved.getByRole('checkbox', {name: 'Осевое биение'})).toBeVisible()
            expect(saved.queryByRole('checkbox', {name: 'Уровень вибрации опоры'})).toBeNull()
        }
    })

    test('оставляет параметр в справочнике и сохраняет два вхождения в одной группе', async () => {
        const {user, openEditor, writes, locator} = await openRuleCard(entry)
        const editor = await openEditor()
        await addParameters(user, editor, 'Осевое биение')
        await addParameters(user, editor, 'Осевое биение')

        const support = {name: 'Опора: Осевое биение'}
        const target = {name: 'Элемент: Осевое биение'}
        const group = within(editor.getByRole('table', {name: 'Параметры в группе'}))
        const rows = group.getAllByRole('row', {name: /Осевое биение/})
        expect(rows).toHaveLength(2)
        const row = within(rows[1]!)
        fireEvent.change(row.getByRole('spinbutton', support), {target: {value: '2'}})
        fireEvent.change(row.getByRole('spinbutton', target), {target: {value: '3'}})
        await user.click(row.getByRole('checkbox', {name: 'Отрицание: Осевое биение'}))
        await user.click(editor.getByRole('button', {name: 'Сохранить правило'}))

        const first = {
            ...locator,
            ordinal: 2,
            referenceParameterId: 321,
            referenceParameterName: 'Осевое биение',
        }
        const second = {
            ...first,
            ordinal: 3,
            logicalFulcrumIndex: 1,
            targetNumber: 2,
            negated: true,
        }
        expect(writes()[0]?.data).toMatchObject({
            changes: {associations: [{locators: [locator, first, second]}]},
        })

        const reopened = await openEditor()
        const supports = reopened.getAllByRole('spinbutton', support)
        expect(supports[0]).toHaveValue(1)
        expect(supports[1]).toHaveValue(2)
        expect(reopened.getAllByRole('spinbutton', target)[1]).toHaveValue(3)
        const picker = await openParameterPicker(user, reopened)
        expect(picker.getByRole('checkbox', {name: 'Осевое биение'})).not.toBeChecked()
    })

    test.each(['Отмена', 'Сохранить правило'])(
        'скрывает ремонтные работы до завершения правки правила — %s',
        async (action) => {
            const {user, openEditor, writes} = await openRuleCard(entry, {repairJobIds: ['RJ-1']})
            const heading = {name: 'Ремонтные работы'}
            const edit = {name: 'Редактировать ремонтные работы'}
            expect(await screen.findByText(/Осмотр опоры/)).toBeVisible()
            const editor = await openEditor()
            expect(screen.queryByRole('heading', heading)).toBeNull()
            expect(screen.queryByRole('button', edit)).toBeNull()
            expect(screen.queryByText(/Осмотр опоры/)).toBeNull()

            await user.click(editor.getByRole('checkbox', {name: 'Правило активно'}))
            await user.click(editor.getByRole('button', {name: action}))
            expect(await screen.findByRole('heading', heading)).toBeVisible()
            expect(screen.getByRole('button', edit)).toBeEnabled()
            expect(await screen.findByText(/Осмотр опоры/)).toBeVisible()
            expect(writes()).toHaveLength(action === 'Отмена' ? 0 : 1)
        },
    )

    test('сохраняет правило и ремонтные работы отдельными запросами', async () => {
        const success = vi.spyOn(toast, 'success')
        const {user, item, sha, locator, writes, openEditor, openWorksEditor} =
            await openRuleCard(entry)
        const editor = await openEditor()
        expect(editor.getByRole('heading', {name: 'Редактирование правила'})).toHaveFocus()
        expect(editor.queryByRole('table', {name: 'Справочник параметров'})).toBeNull()
        expect(editor.queryByRole('table', {name: 'Справочник ремонтных работ'})).toBeNull()
        expect(await editor.findByRole('button', {name: 'Добавить параметры'})).toBeEnabled()
        expect(editor.getByRole('combobox', {name: 'Логическое отношение в группе'})).toBeVisible()
        expect(editor.getByRole('spinbutton', {name: 'Опора: Уровень вибрации'})).toHaveValue(1)
        await user.click(editor.getByRole('checkbox', {name: 'Правило активно'}))
        await addParameters(user, editor, 'Осевое биение', 'Уровень вибрации опоры')
        await user.click(editor.getByRole('button', {name: 'Убрать: Уровень вибрации'}))
        await user.click(screen.getByRole('button', {name: 'Удалить'}))
        await user.click(editor.getByRole('button', {name: 'Убрать: Уровень вибрации опоры'}))
        await user.click(screen.getByRole('button', {name: 'Удалить'}))
        await user.click(editor.getByRole('checkbox', {name: 'Отрицание: Осевое биение'}))
        await user.click(editor.getByRole('button', {name: 'Сохранить правило'}))
        expect(await screen.findByText('Отключён')).toBeInTheDocument()
        await waitFor(() => expect(success).toHaveBeenCalledWith('Правило сохранено'))
        expect(writes()).toEqual([
            {
                iface: 'diaes',
                method: 'updateReferenceDefect',
                data: {
                    catalogItemId: item.id,
                    expectedSemanticSha256: sha,
                    changes: {
                        disabled: true,
                        associations: [
                            {
                                ordinal: 1,
                                relationCode: 0,
                                locators: [
                                    {
                                        ...locator,
                                        referenceParameterId: 321,
                                        referenceParameterName: 'Осевое биение',
                                        negated: true,
                                    },
                                ],
                            },
                        ],
                    },
                },
            },
        ])
        const worksEditor = await openWorksEditor()
        expect(
            worksEditor.getByRole('heading', {name: 'Редактирование ремонтных работ'}),
        ).toHaveFocus()
        expect(worksEditor.queryByRole('table', {name: 'Справочник параметров'})).toBeNull()
        const catalog = entry === 'Справочники'
        expect(!!worksEditor.queryByRole('button', {name: 'Добавить ремонтные работы'})).toBe(
            catalog,
        )
        const assign = (form: ReturnType<typeof within>) =>
            catalog
                ? addRepairs(user, form, 'RJ-1')
                : addRuleEntries(user, form, 'RJ-1. Осмотр опоры')
        await assign(worksEditor)
        await user.click(worksEditor.getByRole('button', {name: 'Отмена'}))
        expect(screen.getByRole('button', {name: 'Редактировать ремонтные работы'})).toHaveFocus()
        expect(writes()).toHaveLength(1)
        const reopened = await openWorksEditor()
        expect(reopened.getByText('Нет назначенных работ')).toBeVisible()
        expect(reopened.queryByRole('button', {name: 'Убрать: Осмотр опоры'})).toBeNull()
        await assign(reopened)
        await user.click(reopened.getByRole('button', {name: 'Сохранить работы'}))
        await waitFor(() => expect(writes()).toHaveLength(2))
        await waitFor(() => expect(success).toHaveBeenCalledWith('Ремонтные работы сохранены'))
        expect(writes()[1]?.data).toEqual({
            catalogItemId: item.id,
            expectedSemanticSha256: sha,
            changes: {repairJobIds: ['RJ-1']},
        })
    })

    test('очищает назначения в черновике и перечитывает их после сохранения', async () => {
        const {user, item, sha, writes, openWorksEditor} = await openRuleCard(entry, {
            repairBranch: true,
            repairJobIds: ['1', '1.1'],
        })
        const editor = await openWorksEditor()
        const clear =
            entry === 'Справочники'
                ? await removeAssignments(user, editor, '1', '1.1')
                : editor.getByRole('button', {name: 'Убрать все назначенные работы'})
        if (entry === 'Рабочая база') {
            clear.focus()
            await user.keyboard('{Enter}')
        }
        expect(editor.getByText('Нет назначенных работ')).toBeVisible()
        expect(clear).toBeDisabled()
        expect(writes()).toHaveLength(0)

        await user.click(editor.getByRole('button', {name: 'Отмена'}))
        const reopened = await openWorksEditor()
        const catalog = entry === 'Справочники'
        expect(
            catalog
                ? reopened.getByRole('cell', {name: 'Осмотр опоры'})
                : reopened.getByRole('button', {name: 'Убрать: Осмотр опоры'}),
        ).toBeVisible()
        expect(
            catalog
                ? reopened.getByRole('cell', {name: 'Проверка крепления'})
                : reopened.getByRole('button', {name: 'Убрать: 1.1. Проверка крепления'}),
        ).toBeVisible()
        if (catalog) await removeAssignments(user, reopened, '1', '1.1')
        else await user.click(reopened.getByRole('button', {name: 'Убрать все назначенные работы'}))
        await user.click(reopened.getByRole('button', {name: 'Сохранить работы'}))

        expect(await screen.findByText('Нет выбранных ремонтных работ')).toBeVisible()
        expect(screen.getByText('Состояние правила')).toHaveTextContent('Активен')
        expect(screen.getByRole('cell', {name: 'Уровень вибрации'})).toBeVisible()
        expect(writes().map(({data}) => data)).toEqual([
            {catalogItemId: item.id, expectedSemanticSha256: sha, changes: {repairJobIds: []}},
        ])
        const saved = await openWorksEditor()
        expect(saved.getByText('Нет назначенных работ')).toBeVisible()
        const available = catalog
            ? await openRepairTree(user, saved)
            : within(saved.getByRole('table', {name: 'Справочник ремонтных работ'}))
        expect(
            catalog
                ? available.getByRole('checkbox', {name: 'Отметить 1', checked: false})
                : available.getByRole('cell', {name: '1. Осмотр опоры'}),
        ).toBeVisible()
        expect(
            catalog
                ? available.getByRole('checkbox', {name: 'Отметить 1.1', checked: false})
                : available.getByRole('cell', {name: '1.1. Проверка крепления'}),
        ).toBeVisible()
    })

    test('оставляет форму открытой и блокирует повторное сохранение при конфликте', async () => {
        const {user, writes, openEditor} = await openRuleCard(entry, {conflict: true})
        const editor = await openEditor()
        await user.click(editor.getByRole('checkbox', {name: 'Правило активно'}))
        const save = editor.getByRole('button', {name: 'Сохранить правило'})
        await user.click(save)
        expect(await editor.findByText(/Открыта устаревшая версия правила/)).toBeInTheDocument()
        expect(save).toBeDisabled()
        await user.click(editor.getByRole('button', {name: 'Отмена'}))
        expect(screen.getByText('Состояние правила')).toHaveTextContent('Активен')
        expect(writes()).toHaveLength(1)
    })

    test.each([false, true])(
        'создаёт и сохраняет группу (пустое правило: %s)',
        async (emptyGroups) => {
            const {user, item, sha, locator, writes, openEditor} = await openRuleCard(entry, {
                emptyGroups,
            })
            const editor = await openEditor()
            expect(editor.queryByRole('button', {name: 'Удалить группу 1'})).not.toBeInTheDocument()
            const label = 'Добавить группу диагностических параметров'
            const addGroup = editor.getByRole('button', {name: label})
            expect(addGroup).toHaveTextContent(label)
            await user.click(addGroup)
            const group = within(
                editor.getByRole('region', {
                    name: emptyGroups ? 'Диагностические параметры' : 'Группа 2',
                }),
            )
            expect(group.getByText('В группе нет параметров')).toBeVisible()
            expect(
                group.getByRole('combobox', {name: 'Логическое отношение в группе'}),
            ).toHaveTextContent(/^И$/)
            expect(writes()).toHaveLength(0)
            await addParameters(user, group, 'Осевое биение')
            await user.click(editor.getByRole('button', {name: 'Сохранить правило'}))

            expect(await screen.findByRole('cell', {name: 'Осевое биение'})).toBeVisible()
            expect(writes().map(({data}) => data)).toEqual([
                {
                    catalogItemId: item.id,
                    expectedSemanticSha256: sha,
                    changes: {
                        associations: [
                            ...(emptyGroups
                                ? []
                                : [{ordinal: 1, relationCode: 0, locators: [locator]}]),
                            {
                                ordinal: emptyGroups ? 1 : 2,
                                relationCode: 0,
                                locators: [
                                    {
                                        ...locator,
                                        referenceParameterId: 321,
                                        referenceParameterName: 'Осевое биение',
                                    },
                                ],
                            },
                        ],
                    },
                },
            ])
        },
    )

    test('удаляет только подтверждённое вхождение ДП и оставляет его в справочнике', async () => {
        const {user, openEditor, writes} = await openRuleCard(entry)
        const editor = await openEditor()
        await addParameters(user, editor, 'Осевое биение')
        await addParameters(user, editor, 'Осевое биение')
        const targets = () => editor.getAllByRole('spinbutton', {name: 'Элемент: Осевое биение'})
        fireEvent.change(targets()[1]!, {target: {value: '3'}})
        const remove = editor.getAllByRole('button', {name: 'Убрать: Осевое биение'})[0]!
        await user.click(remove)
        const dialog = screen.getByRole('dialog', {name: 'Удалить параметр из группы 1?'})
        expect(dialog).toHaveTextContent('Осевое биение')
        expect(dialog).toHaveTextContent('Строка 2')
        expect(within(dialog).getByRole('button', {name: 'Отмена'})).toHaveFocus()
        await user.keyboard('{Escape}')
        expect(targets()).toHaveLength(2)
        await user.click(remove)
        await user.click(screen.getByRole('button', {name: 'Удалить'}))
        expect(targets()).toHaveLength(1)
        expect(targets()[0]).toHaveValue(3)
        const picker = await openParameterPicker(user, editor)
        expect(picker.getByRole('checkbox', {name: 'Осевое биение'})).toBeEnabled()
        expect(writes()).toHaveLength(0)
    })

    test('показывает обе группы и проверяет номер элемента после удаления первой', async () => {
        const {user, openEditor, writes} = await openRuleCard(entry, {twoGroups: true})
        expect(await screen.findByText('Осевое биение')).toBeVisible()
        const editor = await openEditor()
        expect(editor.getByRole('region', {name: 'Группа 1'})).toBeVisible()
        expect(editor.getByRole('region', {name: 'Группа 2'})).toBeVisible()
        fireEvent.change(editor.getByRole('spinbutton', {name: 'Элемент: Осевое биение'}), {
            target: {value: '256'},
        })
        const warning = vi.spyOn(toast, 'warning')
        await user.click(editor.getByRole('button', {name: 'Удалить группу 1'}))
        const dialog = screen.getByRole('dialog', {name: 'Удалить группу 1?'})
        await user.click(within(dialog).getByRole('button', {name: 'Отмена'}))
        expect(editor.getByRole('region', {name: 'Группа 1'})).toBeVisible()
        expect(editor.getByRole('spinbutton', {name: 'Элемент: Осевое биение'})).toHaveValue(256)
        await user.click(editor.getByRole('button', {name: 'Удалить группу 1'}))
        await user.click(screen.getByRole('button', {name: 'Удалить'}))
        expect(editor.queryByRole('spinbutton', {name: 'Опора: Уровень вибрации'})).toBeNull()
        expect(writes()).toHaveLength(0)
        await user.click(editor.getByRole('button', {name: 'Сохранить правило'}))
        expect(warning).toHaveBeenCalledWith('Введите целый номер элемента от 1 до 255.')
        expect(writes()).toHaveLength(0)
    })

    test('показывает свойства правила, для которого запись недоступна', async () => {
        const {writes} = await openRuleCard(entry, {writable: false})
        expect(await screen.findByText('Состояние правила')).toHaveTextContent('Активен')
        expect(screen.queryByRole('button', {name: 'Редактировать правило'})).toBeNull()
        expect(writes()).toHaveLength(0)
    })
})

test('показывает загрузку параметров в открытом редакторе правила', async () => {
    let completeLoad!: () => void
    const parameterLoad = new Promise<void>((resolve) => {
        completeLoad = resolve
    })
    const {openEditor} = await openRuleCard('Справочники', {parameterLoad})
    const editor = await openEditor()

    expect(editor.getByText('Загрузка диагностических параметров…')).toBeVisible()
    expect(editor.queryByText('Нет доступных записей')).not.toBeInTheDocument()

    completeLoad()
    expect(await editor.findByRole('button', {name: 'Добавить параметры'})).toBeEnabled()
    expect(editor.queryByText('Загрузка диагностических параметров…')).not.toBeInTheDocument()
})

test('позволяет повторить загрузку справочника после ошибки в редакторе правила', async () => {
    const options = queryClient.getDefaultOptions()
    queryClient.setDefaultOptions({...options, queries: {...options.queries, retry: false}})
    try {
        let failLoad!: (reason: Error) => void
        const parameterLoad = new Promise<void>((_, reject) => {
            failLoad = reject
        })
        const {user, catalogItems, openEditor} = await openRuleCard('Справочники', {parameterLoad})
        const editor = await openEditor()
        failLoad(new Error('Справочник недоступен'))

        const failure = await editor.findByRole('alert')
        expect(failure).toHaveTextContent('Не удалось загрузить справочник параметров')
        expect(editor.getByRole('spinbutton', {name: 'Опора: Уровень вибрации'})).toBeVisible()
        vi.mocked(catalogsRepository.getItemsByCatalogs).mockImplementation(async (ids) =>
            catalogItems.filter((row) => ids.includes(row.catalog_id)),
        )
        await user.click(within(failure).getByRole('button', {name: 'Повторить'}))

        expect(await editor.findByRole('button', {name: 'Добавить параметры'})).toBeEnabled()
        expect(editor.queryByRole('alert')).not.toBeInTheDocument()
    } finally {
        queryClient.setDefaultOptions(options)
    }
})

test('отбирает доступные параметры по целевому элементу и сбрасывает фильтр', async () => {
    const {user, openEditor} = await openRuleCard('Справочники')
    const picker = await openParameterPicker(user, await openEditor())
    const other = {name: 'Уровень вибрации опоры'}
    await user.click(picker.getByRole('checkbox', other))
    await user.click(picker.getByRole('combobox', {name: 'Тип параметра'}))
    screen.getByRole('option', {name: 'Амплитуда (A)'}).focus()
    await user.keyboard('{Enter}')
    await user.click(picker.getByRole('combobox', {name: 'Целевой элемент'}))
    screen.getByRole('option', {name: 'Вал'}).focus()
    await user.keyboard('{Enter}')
    expect(picker.getByRole('checkbox', {name: 'Осевое биение'})).toBeVisible()
    expect(picker.queryByRole('checkbox', other)).toBeNull()
    await user.click(picker.getByRole('button', {name: 'Сбросить фильтры'}))
    expect(picker.getByRole('checkbox', other)).toBeChecked()
})

test('сохраняет номера опоры и элемента с нулевыми индексами в API', async () => {
    const {user, openEditor, writes, locator} = await openRuleCard('Справочники')
    const editor = await openEditor()
    await addParameters(user, editor, 'Осевое биение')
    const support = editor.getByRole('spinbutton', {name: 'Опора: Осевое биение'})
    const target = editor.getByRole('spinbutton', {name: 'Элемент: Осевое биение'})
    expect(support).toHaveValue(1)
    expect(target).toHaveValue(1)

    const warning = vi.spyOn(toast, 'warning')
    fireEvent.change(support, {target: {value: '3'}})
    fireEvent.change(target, {target: {value: '4'}})
    await user.click(editor.getByRole('button', {name: 'Сохранить правило'}))
    expect(warning).toHaveBeenCalledWith('Номера опор должны идти подряд, начиная с первой.')
    expect(writes()).toHaveLength(0)

    fireEvent.change(support, {target: {value: '2'}})
    await user.click(editor.getByRole('button', {name: 'Сохранить правило'}))
    expect(writes()[0]?.data).toMatchObject({
        changes: {
            associations: [
                {
                    ordinal: 1,
                    locators: [
                        locator,
                        {
                            ...locator,
                            ordinal: 2,
                            referenceParameterId: 321,
                            referenceParameterName: 'Осевое биение',
                            logicalFulcrumIndex: 1,
                            targetNumber: 3,
                        },
                    ],
                },
            ],
        },
    })
})

test('показывает код в назначениях один раз при разных форматах названия', async () => {
    const {openWorksEditor} = await openRuleCard('Справочники', {
        repairBranch: true,
        repairJobIds: ['1', '1.1'],
    })
    const checkTable = async () => {
        const table = within(
            await screen.findByRole('table', {name: 'Назначенные ремонтные работы'}),
        )
        expect(table.getByRole('columnheader', {name: 'Код'})).toBeVisible()
        expect(table.getByRole('columnheader', {name: 'Название'})).toBeVisible()
        expect(await table.findByRole('cell', {name: 'Осмотр опоры'})).toBeVisible()
        expect(table.getByRole('cell', {name: '1'})).toBeVisible()
        expect(table.getByRole('cell', {name: '1.1'})).toBeVisible()
        expect(table.getByRole('cell', {name: 'Проверка крепления'})).toBeVisible()
    }
    await checkTable()
    await openWorksEditor()
    await checkTable()
})

test.each([
    {label: 'ошибке записи', conflict: false, message: 'Запись временно недоступна'},
    {label: 'конфликте версии', conflict: true, message: /Открыта устаревшая версия правила/},
])('не отображает очистку как сохранённую при $label', async ({conflict, message}) => {
    const {user, request, writes, openWorksEditor} = await openRuleCard('Справочники', {
        conflict,
        repairJobIds: ['RJ-1'],
    })
    const editor = await openWorksEditor()
    await removeAssignments(user, editor, 'RJ-1')
    if (!conflict) request.mockRejectedValueOnce(new ApiResponseError('Запись временно недоступна'))
    const save = editor.getByRole('button', {name: 'Сохранить работы'})
    await user.click(save)
    expect(await screen.findByText(message)).toBeVisible()
    await waitFor(() => expect(save).toHaveProperty('disabled', conflict))
    expect(editor.getByText('Нет назначенных работ')).toBeVisible()
    await user.click(editor.getByRole('button', {name: 'Отмена'}))
    expect(screen.getByText('Осмотр опоры')).toBeVisible()
    expect(writes()).toHaveLength(1)
})

test('находит прежний буквенный код работы в любом регистре', async () => {
    const {user, openWorksEditor} = await openRuleCard('Справочники')
    const tree = await openRepairTree(user, await openWorksEditor())
    const search = tree.getByRole('textbox', {name: 'Поиск по ремонтным работам'})
    for (const value of ['RJ-1', 'rj-1']) {
        fireEvent.change(search, {target: {value}})
        expect(tree.getByRole('checkbox', {name: 'Отметить RJ-1'})).toBeVisible()
    }
})

test('поиск по коду и названию сохраняет отметки до отмены выбора', async () => {
    const {user, openWorksEditor, writes} = await openRuleCard('Справочники', {repairBranch: true})
    const editor = await openWorksEditor()
    const tree = await openRepairTree(user, editor)
    const search = tree.getByRole('textbox', {name: 'Поиск по ремонтным работам'})
    fireEvent.change(search, {target: {value: '1.2'}})
    await user.click(await tree.findByRole('checkbox', {name: 'Отметить 1.2'}))
    expect(tree.queryByRole('checkbox', {name: 'Отметить 1.1'})).toBeNull()
    fireEvent.change(search, {target: {value: 'крепления'}})
    expect(tree.getByRole('checkbox', {name: 'Отметить 1.1'})).toBeVisible()
    expect(tree.queryByRole('checkbox', {name: 'Отметить 1.2'})).toBeNull()
    await user.clear(search)
    expect(tree.getByRole('checkbox', {name: 'Отметить 1.2'})).toBeChecked()
    await user.click(tree.getByRole('button', {name: 'Отмена'}))
    expect(editor.getByText('Нет назначенных работ')).toBeVisible()
    const reopened = await openRepairTree(user, editor)
    expect(reopened.getByRole('checkbox', {name: 'Отметить 1.2'})).not.toBeChecked()
    expect(writes()).toHaveLength(0)
})

test('распознаёт назначение с точкой в конце кода и сохраняет исходное значение', async () => {
    const {user, writes, openWorksEditor} = await openRuleCard('Справочники', {
        repairBranch: true,
        repairJobIds: ['1.1.'],
    })
    expect(await screen.findByRole('cell', {name: 'Проверка крепления'})).toBeVisible()
    const editor = await openWorksEditor()
    const assigned = within(editor.getByRole('table', {name: 'Назначенные ремонтные работы'}))
    expect(assigned.getByRole('cell', {name: '1.1.'})).toBeVisible()
    expect(assigned.getByRole('cell', {name: 'Проверка крепления'})).toBeVisible()
    await addRepairs(user, editor, '1')
    expect(assigned.getAllByRole('cell', {name: 'Проверка крепления'})).toHaveLength(1)
    await user.click(editor.getByRole('button', {name: 'Сохранить работы'}))
    expect(writes()[0]?.data).toMatchObject({changes: {repairJobIds: ['1.1.', '1', '1.2']}})
    expect(
        await screen.findByRole('button', {name: 'Редактировать ремонтные работы'}),
    ).toBeVisible()
    expect(screen.getByRole('cell', {name: '1.1.'})).toBeVisible()
})

test('отмечает ветку вместе с потомками, пропускает виртуальные узлы и повторные назначения', async () => {
    const {user, openWorksEditor, writes, catalogItems} = await openRuleCard('Справочники', {
        repairBranch: true,
    })
    const work = catalogItems.find((row) => row.ciid === '1.2')!
    catalogItems.push({...work, id: 608, ciid: '1.4.1', name: 'Регулировка зазора'})
    const editor = await openWorksEditor()
    const tree = await openRepairTree(user, editor)
    expect(tree.queryByRole('button', {name: 'Создать ремонтную работу'})).toBeNull()
    const mark = (code: string) => tree.getByRole('checkbox', {name: `Отметить ${code}`})
    await user.click(mark('1'))
    expect(mark('1.1')).toBeChecked()
    expect(mark('1.4.1')).toBeChecked()
    await user.click(mark('1.4'))
    expect(mark('1.4.1')).not.toBeChecked()
    await user.click(mark('1.1'))
    await user.click(tree.getByRole('button', {name: 'Добавить'}))
    expect(editor.getByRole('cell', {name: 'Осмотр опоры'})).toBeVisible()
    expect(editor.getByRole('cell', {name: 'Замер зазора'})).toBeVisible()
    expect(editor.queryByRole('cell', {name: 'Регулировка зазора'})).toBeNull()
    expect(editor.queryByRole('cell', {name: 'Проверка крепления'})).toBeNull()
    await addRepairs(user, editor, '1.4', '1')
    expect(writes()).toHaveLength(0)
    await user.click(editor.getByRole('button', {name: 'Сохранить работы'}))
    expect(writes()).toHaveLength(1)
    expect(writes()[0]?.data).toMatchObject({changes: {repairJobIds: ['1', '1.2', '1.1', '1.4.1']}})
    const saved = await openWorksEditor()
    expect(saved.getAllByRole('checkbox', {name: /^Выбрать работу /})).toHaveLength(4)
    expect(saved.getByRole('cell', {name: 'Регулировка зазора'})).toBeVisible()
})

test('после подтверждения снимает только выделенные назначения, сохраняя работы в справочнике', async () => {
    const {user, openWorksEditor, request, writes} = await openRuleCard('Справочники', {
        repairBranch: true,
        repairJobIds: ['1', '1.1', '1.2'],
        createRepair: true,
    })
    const editor = await openWorksEditor()
    const remove = editor.getByRole('button', {name: 'Снять выбранные назначения'})
    expect(remove).toBeDisabled()
    await user.click(editor.getByRole('checkbox', {name: 'Выбрать работу 1'}))
    await user.click(editor.getByRole('checkbox', {name: 'Выбрать работу 1.2'}))
    await user.click(remove)
    await user.click(screen.getByRole('button', {name: 'Нет'}))
    expect(editor.getAllByRole('checkbox', {name: /^Выбрать работу /})).toHaveLength(3)
    await user.click(remove)
    await user.click(screen.getByRole('button', {name: 'Да'}))
    expect(editor.getAllByRole('checkbox', {name: /^Выбрать работу /})).toHaveLength(1)
    expect(editor.getByRole('cell', {name: 'Проверка крепления'})).toBeVisible()
    await user.click(editor.getByRole('button', {name: 'Сохранить работы'}))
    expect(writes()[0]?.data).toMatchObject({changes: {repairJobIds: ['1.1']}})
    const tree = await openRepairTree(user, await openWorksEditor())
    expect(tree.getByRole('checkbox', {name: 'Отметить 1.2'})).toBeVisible()
    expect(
        request.mock.calls.some(([command]) => command.method === apiMethods.deleteRepairWork),
    ).toBe(false)
})

test('без корневой категории создание недоступно, свойства и удаление существующей работы доступны', async () => {
    const {user, openWorksEditor} = await openRuleCard('Справочники', {
        repairBranch: true,
        createRepair: true,
    })
    const editor = await openWorksEditor()
    await act(async () => {
        queryClient.setQueryData(queryKeys.catalogs.categories(), [])
    })
    const tree = await openRepairTree(user, editor)
    await user.click(tree.getByRole('button', {name: 'Выбрать 1.2'}))
    expect(tree.getByRole('button', {name: 'Создать ремонтную работу'})).toBeDisabled()
    expect(tree.getByRole('button', {name: 'Изменить ремонтную работу'})).toBeEnabled()
    await waitFor(() =>
        expect(tree.getByRole('button', {name: 'Удалить ремонтную работу'})).toBeEnabled(),
    )
})

test('из дерева переименовывает назначенную работу и удаляет свободную без записи правила', async () => {
    const {user, openWorksEditor, request, writes} = await openRuleCard('Справочники', {
        repairBranch: true,
        repairJobIds: ['1.1'],
        createRepair: true,
    })
    const editor = await openWorksEditor()
    const tree = await openRepairTree(user, editor)
    await user.click(await tree.findByRole('button', {name: 'Выбрать 1.1'}))
    expect(tree.getByRole('checkbox', {name: 'Отметить 1.1'})).not.toBeChecked()
    await user.click(tree.getByRole('button', {name: 'Изменить ремонтную работу'}))
    const form = within(await screen.findByRole('dialog', {name: 'Свойства ремонтной работы'}))
    expect(form.getByRole('textbox', {name: 'Код работы'})).toHaveValue('1.1')
    const name = form.getByRole('textbox', {name: 'Название работы'})
    expect(name).toHaveValue('Проверка крепления')
    fireEvent.change(name, {target: {value: 'Проверка гаек'}})
    await user.click(form.getByRole('button', {name: 'Сохранить'}))
    expect(await tree.findByText(/Проверка гаек/)).toBeVisible()
    expect(request).toHaveBeenCalledWith(
        {
            iface: apiIfaces.catalogItem,
            method: apiMethods.update,
            data: {id: 606, name: '1.1. Проверка гаек'},
        },
        expect.any(Function),
    )
    await user.click(tree.getByRole('button', {name: 'Выбрать 1.2'}))
    const remove = tree.getByRole('button', {name: 'Удалить ремонтную работу'})
    await user.click(remove)
    await user.click(screen.getByRole('button', {name: 'Нет'}))
    expect(
        request.mock.calls.some(([command]) => command.method === apiMethods.deleteRepairWork),
    ).toBe(false)
    await user.click(remove)
    await user.click(screen.getByRole('button', {name: 'Да'}))
    await waitFor(() => expect(tree.queryByRole('button', {name: 'Выбрать 1.2'})).toBeNull())
    expect(request).toHaveBeenCalledWith(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.deleteRepairWork,
            data: {catalogItemId: 607, expectedCode: '1.2'},
        },
        expect.any(Function),
    )
    await user.click(tree.getByRole('button', {name: 'Отмена'}))
    expect(editor.getByRole('cell', {name: 'Проверка гаек'})).toBeVisible()
    await user.click(editor.getByRole('button', {name: 'Отмена'}))
    expect(await screen.findByRole('cell', {name: 'Проверка гаек'})).toBeVisible()
    const reopened = await openRepairTree(user, await openWorksEditor())
    expect(reopened.queryByRole('checkbox', {name: 'Отметить 1.2'})).toBeNull()
    expect(writes()).toHaveLength(0)
})

test.each(['Рабочая база', 'Справочники'])(
    '%s — создаёт работу и назначает её из справочника',
    async (entry) => {
        const {user, openWorksEditor, request, writes} = await openRuleCard(entry, {
            createRepair: true,
            repairBranch: true,
        })
        const editor = await openWorksEditor()
        const tree = entry === 'Справочники' ? await openRepairTree(user, editor) : null
        if (tree) {
            await user.click(tree.getByRole('checkbox', {name: 'Отметить 1.1'}))
            await user.click(tree.getByRole('button', {name: 'Свернуть 1'}))
        } else await addRuleEntries(user, editor, '1. Осмотр опоры')
        const search = tree
            ? tree.getByRole('textbox', {name: 'Поиск по ремонтным работам'})
            : editor.getByRole('searchbox', {name: 'Поиск: справочник ремонтных работ'})
        fireEvent.change(search, {target: {value: 'Замер'}})
        const create = await (tree ?? editor).findByRole('button', {
            name: 'Создать ремонтную работу',
        })
        await user.click(create)
        let picker = within(screen.getByRole('dialog', {name: 'Новая ремонтная работа'}))
        await user.type(picker.getByRole('textbox', {name: 'Код работы'}), '1.3')
        await user.click(picker.getByRole('button', {name: 'Отмена'}))
        expect(search).toHaveValue('Замер')
        expect(
            tree
                ? tree.getByRole('checkbox', {name: 'Отметить 1.2'})
                : editor.getByRole('button', {name: 'Убрать: Осмотр опоры'}),
        ).toBeVisible()
        expect(
            request.mock.calls.filter(([command]) => command.method === apiMethods.create),
        ).toEqual([])
        await user.click(create)
        picker = within(screen.getByRole('dialog', {name: 'Новая ремонтная работа'}))
        expect(picker.getByRole('textbox', {name: 'Код работы'})).toHaveValue('')
        await user.type(picker.getByRole('textbox', {name: 'Код работы'}), '1.3')
        await user.type(picker.getByRole('textbox', {name: 'Название работы'}), 'Проверка болтов')
        const categoriesKey = queryKeys.catalogs.categories()
        const originalCategories = queryClient.getQueryData<CatalogCategory[]>(categoriesKey)
        await act(async () => {
            queryClient.setQueryData(categoriesKey, [])
        })
        expect(picker.getByRole('textbox', {name: 'Код работы'})).toHaveValue('1.3')
        await waitFor(() => expect(picker.getByRole('button', {name: 'Сохранить'})).toBeDisabled())
        await act(async () => {
            queryClient.setQueryData(categoriesKey, originalCategories)
        })
        await waitFor(() => expect(picker.getByRole('button', {name: 'Сохранить'})).toBeEnabled())
        const notifyError = vi.spyOn(toast, 'error')
        request.mockRejectedValueOnce(new ApiResponseError('Запись временно недоступна'))
        await user.click(picker.getByRole('button', {name: 'Сохранить'}))
        expect(notifyError).toHaveBeenCalledWith('Не удалось сохранить ремонтную работу', {
            description: 'Запись временно недоступна',
        })
        expect(picker.getByRole('textbox', {name: 'Код работы'})).toHaveValue('1.3')
        expect(picker.getByRole('textbox', {name: 'Название работы'})).toHaveValue(
            'Проверка болтов',
        )
        await user.click(picker.getByRole('button', {name: 'Сохранить'}))

        expect(writes()).toHaveLength(0)
        if (tree) {
            await user.click(await tree.findByRole('checkbox', {name: 'Отметить 1.3'}))
            await user.click(tree.getByRole('button', {name: 'Добавить'}))
        } else await addRuleEntries(user, editor, '1.3. Проверка болтов')
        expect(search).toHaveValue('')
        expect(
            tree
                ? editor.getByRole('cell', {name: 'Проверка болтов'})
                : editor.getByRole('button', {name: 'Убрать: 1.3. Проверка болтов'}),
        ).toBeVisible()
        await user.click(editor.getByRole('button', {name: 'Сохранить работы'}))
        expect(writes()[0]?.data).toMatchObject({
            changes: {repairJobIds: [tree ? '1.1' : '1', '1.3']},
        })
    },
)

test('после потери ответа повторно проверяет код уже созданной работы', async () => {
    const {user, openWorksEditor, request, catalogItems} = await openRuleCard('Справочники', {
        createRepair: true,
    })
    const editor = await openWorksEditor()
    const tree = await openRepairTree(user, editor)
    await user.click(await tree.findByRole('button', {name: 'Создать ремонтную работу'}))
    const picker = within(screen.getByRole('dialog', {name: 'Новая ремонтная работа'}))
    await user.type(picker.getByRole('textbox', {name: 'Код работы'}), '1.3')
    await user.type(picker.getByRole('textbox', {name: 'Название работы'}), 'Проверка болтов')
    request.mockImplementationOnce(async () => {
        catalogItems.push({
            id: 610,
            catalog_id: 9,
            parent_id: 90,
            catalog_category_id: null,
            ciid: '1.3',
            name: '1.3. Проверка болтов',
            details: null,
            path: null,
            order_index: 0,
            deleted_at: null,
        })
        throw new Error('Ответ потерян')
    })
    const warning = vi.spyOn(toast, 'warning')
    await user.click(picker.getByRole('button', {name: 'Сохранить'}))
    const save = await picker.findByRole('button', {name: 'Сохранить'})
    await waitFor(() => expect(save).toBeEnabled())
    await user.click(save)
    expect(warning).toHaveBeenCalledWith('Запись с таким кодом и названием уже есть')
    expect(
        request.mock.calls.filter(([command]) => command.method === apiMethods.create),
    ).toHaveLength(1)
    await user.click(picker.getByRole('button', {name: 'Отмена'}))
    expect(await tree.findByRole('button', {name: 'Выбрать 1.3'})).toBeVisible()
})

test('удаление всей ветки из выбора очищает её отметки и черновые назначения без записи правила', async () => {
    const {user, openWorksEditor, writes, request} = await openRuleCard('Справочники', {
        repairBranch: true,
        branchDelete: true,
        createRepair: true,
        repairJobIds: [],
    })
    const editor = await openWorksEditor()
    const first = await openRepairTree(user, editor)
    await user.click(await first.findByRole('checkbox', {name: 'Отметить 1'}))
    await user.click(first.getByRole('button', {name: 'Добавить'}))
    expect(editor.getByRole('cell', {name: 'Проверка крепления'})).toBeVisible()
    const tree = await openRepairTree(user, editor)
    await user.click(await tree.findByRole('checkbox', {name: 'Отметить 1'}))
    await user.click(tree.getByRole('button', {name: 'Удалить ремонтную работу'}))
    await user.click(await screen.findByRole('button', {name: 'Да'}))
    await waitFor(() => expect(tree.queryByRole('button', {name: 'Выбрать 1.1'})).toBeNull())
    expect(
        request.mock.calls.filter(([cmd]) => cmd.method === apiMethods.deleteRepairWorkBranch),
    ).toHaveLength(1)
    expect(tree.getByRole('button', {name: 'Добавить'})).toBeDisabled()
    await user.click(tree.getByRole('button', {name: 'Отмена'}))
    expect(editor.getByText('Нет назначенных работ')).toBeVisible()
    expect(writes()).toHaveLength(0)
})
