import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import type {CatalogItem} from '@/entities/catalog'
import {catalogsRepository} from '@/features/catalog-tree'
import {CatalogsPage} from '@/pages/catalogs'
import {apiMethods, diezApi, queryClient, queryKeys} from '@/shared/api'

afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    queryClient.clear()
    localStorage.clear()
})

const before = 'A'.repeat(64)
const after = 'B'.repeat(64)
const name = 'Износ опоры'
const item: CatalogItem = {
    id: 460,
    catalog_id: 2,
    parent_id: 21,
    catalog_category_id: null,
    name,
    ciid: '92',
    path: null,
    deleted_at: null,
    order_index: 1,
    details: {associations: [{ordinal: 1, relationCode: 0, locators: []}]},
}
const button = (name: string) => screen.getByRole('button', {name})

function open({
    empty = false,
    explicit = false,
    conflict = false,
    changed = false,
    create = true,
    remove = true,
    staleGroup = false,
    update = true,
    refuseGroup = false,
    graphUnavailable = false,
    properties = false,
    unchangedEdit = false,
    wrongReply = false,
    oldReadback = false,
    delay,
}: {
    empty?: boolean
    explicit?: boolean
    conflict?: boolean
    changed?: boolean
    create?: boolean
    remove?: boolean
    staleGroup?: boolean
    update?: boolean
    refuseGroup?: boolean
    graphUnavailable?: boolean
    properties?: boolean
    unchangedEdit?: boolean
    wrongReply?: boolean
    oldReadback?: boolean
    delay?: Promise<void>
} = {}) {
    let items = empty
        ? []
        : delay
          ? [item, {...item, id: 461, name: 'Перекос'}]
          : staleGroup
            ? [
                  {
                      ...item,
                      details: {
                          associations: [
                              {ordinal: 1, relationCode: 1, locators: []},
                              {ordinal: 2, relationCode: 0, locators: []},
                          ],
                      },
                  },
              ]
            : [item]
    let sha = before
    let reads = 0
    const user = userEvent.setup()
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 2,
            type: 'diag_state',
            name: 'Дополнительные',
            cid: '_DS_EXTRA',
            is_editable_by_user: false,
            description: null,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([
        {
            id: 21,
            catalog_id: 2,
            parent_id: null,
            name: 'Опора',
            order_index: 0,
            ciid: null,
            path: null,
            deleted_at: null,
        },
        ...(properties
            ? [
                  {
                      id: 22,
                      catalog_id: 2,
                      parent_id: null,
                      name: 'Вал',
                      order_index: 1,
                      ciid: null,
                      path: null,
                      deleted_at: null,
                  },
              ]
            : []),
    ])
    vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockImplementation(async () => [...items])
    const error = vi.spyOn(toast, 'error').mockImplementation(() => '')
    const warning = vi.spyOn(toast, 'warning').mockImplementation(() => '')
    const writes: unknown[] = []
    let rule = {
        sourceId: 92,
        name,
        targetClassId: 167,
        targetNumber: 2,
        alternative: true,
        disabled: false,
        associations: [{ordinal: 1, relationCode: 0, locators: []}],
        repairJobIds: [],
    }
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async ({method, data}, parse) => {
            switch (method) {
                case apiMethods.getCapabilities:
                    return parse({
                        methods: {
                            [apiMethods.createReferenceDefect]: create,
                            [apiMethods.deleteReferenceDefect]: remove,
                            [apiMethods.updateReferenceDefect]: update,
                            [apiMethods.editReferenceDefect]: properties,
                        },
                        referenceDefects: {
                            serverWriteEnabled: true,
                            createSupported: true,
                            ruleCreateSupported: true,
                            deleteSupported: true,
                            ruleDeleteSupported: true,
                            targetNumberBase: 0,
                            createTargetCategoryPaths: {167: 'Опора', 168: 'Вал'},
                        },
                    })
                case apiMethods.getDiagnosticReferenceStateGraph:
                    return parse({graphJson: JSON.stringify({states: [rule]})})
                case apiMethods.getReferenceDefects:
                    if (graphUnavailable) return parse({})
                    return parse({
                        contractVersion: 1,
                        semanticSha256: sha,
                        shaParityVerified: true,
                        states: items.map(() => rule),
                    })
                case apiMethods.getReferenceDefectCardRules:
                    reads++
                    return parse({
                        contractVersion: 1,
                        catalogItemId: (data as {catalogItemId: number}).catalogItemId,
                        catalogCard: {categoryPath: 'Опора', details: item.details},
                        linkOrigin: explicit ? 'explicit' : 'legacy-single',
                        revision: 0,
                        sourceIds: [92],
                        rules: [rule],
                        shaParityVerified: true,
                        graphSemanticSha256: changed && reads > 1 ? after : sha,
                    })
                case apiMethods.getReferenceDefect:
                    return parse({
                        catalogItemId: item.id,
                        sourceId: 92,
                        catalogDetailsVerified: true,
                        writable: true,
                        shaParityVerified: true,
                        state: rule,
                        semanticSha256: sha,
                    })
                case apiMethods.getReferenceDefectCapabilities:
                    return parse({
                        serverWriteEnabled: true,
                        updateSupported: true,
                        updateScope: ['associations'],
                        renameSupported: properties,
                        editSupported: properties,
                    })
                case apiMethods.editReferenceDefect: {
                    writes.push(data)
                    if (conflict) {
                        sha = after
                        throw new Error('DIAG_DEFECT_GRAPH_CONFLICT')
                    }
                    if (refuseGroup) throw new Error('DIAG_DEFECT_ASSIGNMENT_CONFLICT')
                    if (unchangedEdit)
                        return parse({
                            contractVersion: 1,
                            catalogItemId: item.id,
                            sourceId: rule.sourceId,
                            changed: false,
                            previousSemanticSha256: sha,
                            semanticSha256: sha,
                            updatedState: rule,
                            databaseWritePerformed: false,
                            deviceWritePerformed: false,
                        })
                    const updatedState = {
                        ...rule,
                        name: 'Износ вала',
                        targetClassId: 168,
                        targetNumber: 0,
                    }
                    if (!wrongReply && !oldReadback) {
                        rule = updatedState
                        items = [{...item, name: rule.name, parent_id: 22}]
                        sha = after
                    }
                    return parse({
                        contractVersion: 1,
                        catalogItemId: item.id,
                        sourceId: wrongReply ? 93 : 92,
                        changed: true,
                        previousSemanticSha256: before,
                        semanticSha256: after,
                        updatedState,
                        databaseWritePerformed: true,
                        deviceWritePerformed: false,
                        refreshPublished: true,
                    })
                }
                case apiMethods.updateReferenceDefect:
                    writes.push(data)
                    if (delay) await delay
                    if (refuseGroup) throw new Error('DIAG_DEFECT_PARAMETER_UNRESOLVED: 127')
                    return parse({refreshPublished: !delay})
                case apiMethods.createReferenceDefect:
                case apiMethods.deleteReferenceDefect: {
                    writes.push(data)
                    if (conflict) throw new Error('DIAG_DEFECT_GRAPH_CONFLICT')
                    const created = method === apiMethods.createReferenceDefect
                    if (delay) await delay
                    items = created ? [item] : items.filter((row) => row.id !== 460)
                    sha = after
                    return parse({
                        contractVersion: 1,
                        catalogItemId: item.id,
                        sourceId: 92,
                        changed: true,
                        previousSemanticSha256: before,
                        semanticSha256: after,
                        databaseWritePerformed: true,
                        deviceWritePerformed: false,
                        refreshPublished: false,
                        ...(created ? {created: true, updatedState: rule} : {deleted: true}),
                    })
                }
                default:
                    throw new Error(String(method))
            }
        })
    render(
        <AppProviders>
            <MemoryRouter initialEntries={['/catalogs?tab=defects' + (empty ? '' : '&node=460')]}>
                <CatalogsPage />
            </MemoryRouter>
        </AppProviders>,
    )
    return {user, writes, error, warning, request}
}

test('создаёт первое дополнительное ДС, открывает карточку и перечитывает версию', async () => {
    const {user, writes, warning, request} = open({empty: true, remove: false})
    await waitFor(() =>
        expect(queryClient.getQueryData(queryKeys.catalogs.itemsByCatalogs([2]))).toEqual([]),
    )
    fireEvent.mouseDown(await screen.findByRole('tab', {name: 'Дополнительные'}), {button: 0})
    await waitFor(() => expect(button('Создать ДС')).toBeEnabled())
    await user.click(button('Создать ДС'))
    const input = await screen.findByRole('textbox', {name: 'Название'})
    await user.type(input, '  ' + name + ' ')
    const number = screen.getByRole('spinbutton', {name: 'Номер целевого элемента'})
    expect(number).toHaveValue(1)
    fireEvent.change(number, {target: {value: '32768'}})
    await user.click(button('Создать'))
    expect(writes).toEqual([])
    fireEvent.change(number, {target: {value: '3'}})
    await user.click(button('Создать'))
    expect(await screen.findByRole('heading', {name})).toBeVisible()
    expect(await screen.findByRole('button', {name: 'Редактировать правило'})).toBeEnabled()
    expect(writes).toEqual([
        {
            name,
            categoryId: 21,
            targetClassId: 167,
            targetNumber: 2,
            alternative: true,
            expectedSemanticSha256: before,
        },
    ])
    expect(button('Удалить ДС')).toBeDisabled()
    expect(warning).toHaveBeenCalledWith(expect.stringMatching(/уведомить/))
    expect(
        request.mock.calls.filter(([cmd]) => cmd.method === apiMethods.getReferenceDefects).length,
    ).toBeGreaterThanOrEqual(2)
})

test('удаляет последнее ДС по свежей единственной связи и очищает выбор', async () => {
    const {user, writes} = open({create: false})
    const allItems = queryKeys.catalogs.itemsByCatalogs([1, 2, 4])
    const otherList = queryKeys.catalogs.itemsByCatalogs([2, 4])
    const other = {...item, id: 461}
    queryClient.setQueryData(allItems, [item, other])
    queryClient.setQueryData(otherList, [item, other])
    queryClient.setQueryData(queryKeys.database.aggregate(99), [])
    await waitFor(() => expect(button('Удалить ДС')).toBeEnabled())
    expect(button('Создать ДС')).toBeDisabled()
    await user.click(button('Удалить ДС'))
    expect(await screen.findByText('Выберите дефект из дерева')).toBeVisible()
    expect(writes).toEqual([{catalogItemId: 460, sourceId: 92, expectedSemanticSha256: before}])
    expect(
        queryClient.getQueryData(queryKeys.catalogs.referenceDefectCardRules(460)),
    ).toBeUndefined()
    expect(queryClient.getQueryState(queryKeys.database.aggregate(99))?.isInvalidated).toBe(true)
    expect(queryClient.getQueryData(allItems)).toEqual([other])
    expect(queryClient.getQueryData(otherList)).toEqual([other])
})

test('при сбое чтения версии перед созданием ДС сообщает об ошибке один раз', async () => {
    const {user, writes, request, error, warning} = open({graphUnavailable: true})
    await waitFor(() => expect(button('Создать ДС')).toBeEnabled())
    await user.click(button('Создать ДС'))
    const input = await screen.findByRole('textbox', {name: 'Название'})
    fireEvent.change(input, {target: {value: 'Отклонение'}})
    await user.click(button('Создать'))
    await waitFor(() => expect(error).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(queryClient.isMutating()).toBe(0))
    expect(input).toHaveValue('Отклонение')
    expect(writes).toEqual([])
    expect(
        request.mock.calls.filter(([cmd]) => cmd.method === apiMethods.getReferenceDefects),
    ).toHaveLength(1)
    expect(warning).not.toHaveBeenCalled()
})

test('метка типа в диалоге создания ДС связана со своим полем поверх редактора', async () => {
    const {user} = open({properties: true})
    await user.click(await screen.findByRole('button', {name: 'Редактировать правило'}))
    const original = await screen.findByRole('combobox', {name: 'Тип'})
    await user.click(button('Создать ДС'))
    const dialog = within(await screen.findByRole('dialog'))
    const field = dialog.getByRole('combobox')
    expect(field.id).not.toBe(original.id)
    expect(dialog.getByLabelText('Тип')).toBe(field)
})

test('после конфликта создания сохраняет ввод и не повторяет запись', async () => {
    const {user, writes, error} = open({conflict: true})
    await waitFor(() => expect(button('Создать ДС')).toBeEnabled())
    await user.click(button('Создать ДС'))
    const input = await screen.findByRole('textbox', {name: 'Название'})
    fireEvent.change(input, {target: {value: 'Отклонение'}})
    await user.click(button('Создать'))
    await waitFor(() =>
        expect(error).toHaveBeenCalledWith(expect.stringMatching(/Справочник изменился/)),
    )
    await waitFor(() => expect(button('Отмена')).toBeEnabled())
    expect(input).toHaveValue('Отклонение')
    await user.click(button('Отмена'))
    expect(writes).toHaveLength(1)
    expect(screen.getByRole('heading', {name})).toBeVisible()
})

test('не удаляет явную связь даже с единственным правилом', async () => {
    const {writes} = open({explicit: true})
    await screen.findByText('Состояние правила')
    expect(button('Удалить ДС')).toBeDisabled()
    expect(writes).toEqual([])
})

test.each([true, false])(
    'не повторяет удаление при смене версии до записи или отказе API (%s)',
    async (changed) => {
        const {user, writes, error} = open({conflict: true, changed})
        await waitFor(() => expect(button('Удалить ДС')).toBeEnabled())
        await user.click(button('Удалить ДС'))
        await waitFor(() => expect(error).toHaveBeenCalled())
        expect(writes).toHaveLength(changed ? 0 : 1)
        expect(screen.getByRole('heading', {name})).toBeVisible()
    },
)

test('удаление выбранной группы сохраняет пустой состав, не удаляя ДС', async () => {
    const {user, writes} = open()
    await user.click(await screen.findByRole('button', {name: 'Раскрыть ' + name}))
    await user.click(button('Группа 1'))
    await waitFor(() => expect(button('Удалить группу')).toBeEnabled())
    await user.click(button('Удалить группу'))
    const dialog = screen.getByRole('dialog', {name: 'Удалить группу 1?'})
    expect(dialog).toHaveTextContent('сразу')
    expect(writes).toEqual([])
    await user.click(within(dialog).getByRole('button', {name: 'Отмена'}))
    expect(screen.getByText('Состав группы')).toBeVisible()
    expect(writes).toEqual([])
    await user.click(button('Удалить группу'))
    await user.click(button('Удалить'))
    await waitFor(() =>
        expect(writes).toEqual([
            {catalogItemId: 460, expectedSemanticSha256: before, changes: {associations: []}},
        ]),
    )
    expect(await screen.findByRole('heading', {name})).toBeVisible()
})

test.each([{staleGroup: true}, {update: false}])(
    'не удаляет группу из устаревшего дерева или без метода обновления (%o)',
    async (options) => {
        const {user, writes} = open(options)
        await user.click(await screen.findByRole('button', {name: 'Раскрыть ' + name}))
        await user.click(button('Группа 1'))
        await waitFor(() =>
            expect(
                queryClient.getQueryData(queryKeys.catalogs.referenceDefectCapabilities),
            ).toBeDefined(),
        )
        expect(button('Удалить группу')).toBeDisabled()
        expect(writes).toEqual([])
    },
)

test('при отказе находит в ошибке код ДП и оставляет выбранную группу', async () => {
    const {user, error} = open({refuseGroup: true})
    await user.click(await screen.findByRole('button', {name: 'Раскрыть ' + name}))
    await user.click(button('Группа 1'))
    await waitFor(() => expect(button('Удалить группу')).toBeEnabled())
    await user.click(button('Удалить группу'))
    await user.click(button('Удалить'))
    await waitFor(() =>
        expect(error).toHaveBeenCalledWith(
            expect.stringMatching(/диагностический параметр с кодом 127/),
        ),
    )
    expect(screen.getByText('Состав группы')).toBeVisible()
})

test.each(['Раскрыть ' + name, 'Опора'])(
    'не удаляет скрытую группу после сворачивания узла «%s»',
    async (branch) => {
        const {user, writes} = open()
        await user.click(await screen.findByRole('button', {name: 'Раскрыть ' + name}))
        await user.click(button('Группа 1'))
        await waitFor(() => expect(button('Удалить группу')).toBeEnabled())
        await user.click(button(branch))
        expect(screen.queryByRole('button', {name: 'Группа 1'})).toBeNull()
        expect(button('Удалить группу')).toBeDisabled()
        await user.click(button('Удалить группу'))
        expect(writes).toEqual([])
    },
)

test.each([true, false])(
    'после смены карточки сообщает о результате удаления группы (отказ %s)',
    async (refuseGroup) => {
        let resolve!: () => void
        const delay = new Promise<void>((done) => {
            resolve = done
        })
        const {user, writes, error, warning} = open({delay, refuseGroup})
        await user.click(await screen.findByRole('button', {name: 'Раскрыть ' + name}))
        await user.click(button('Группа 1'))
        await waitFor(() => expect(button('Удалить группу')).toBeEnabled())
        await user.click(button('Удалить группу'))
        await user.click(button('Удалить'))
        await waitFor(() => expect(writes).toHaveLength(1))
        await user.click(button('Перекос'))
        resolve()
        await waitFor(() => expect(queryClient.isMutating()).toBe(0))
        expect(screen.getByRole('heading', {name: 'Перекос'})).toBeVisible()
        const message = refuseGroup ? /параметр с кодом 127/ : /уведомить сервер расчёта/
        expect(refuseGroup ? error : warning).toHaveBeenCalledWith(expect.stringMatching(message))
        expect(refuseGroup ? warning : error).not.toHaveBeenCalled()
    },
)

test('не удаляет скрытое поиском состояние', async () => {
    open()
    await waitFor(() => expect(button('Удалить ДС')).toBeEnabled())
    fireEvent.change(screen.getByRole('textbox', {name: 'Поиск по дефектам'}), {
        target: {value: 'вал'},
    })
    await screen.findByText('Ничего не найдено.')
    expect(button('Удалить ДС')).toBeDisabled()
})

test('завершение удаления не сбрасывает новую выбранную карточку', async () => {
    let resolve!: () => void
    const promise = new Promise<void>((done) => {
        resolve = done
    })
    const {user, writes} = open({delay: promise})
    await waitFor(() => expect(button('Удалить ДС')).toBeEnabled())
    await user.click(button('Удалить ДС'))
    await waitFor(() => expect(writes).toHaveLength(1))
    await user.click(button('Перекос'))
    resolve()
    await waitFor(() => expect(queryClient.isMutating()).toBe(0))
    expect(screen.getByRole('heading', {name: 'Перекос'})).toBeVisible()
})

test('на старом сервере свойства правила остаются доступны только для чтения', async () => {
    const {user} = open()
    await user.click(await screen.findByRole('button', {name: 'Редактировать правило'}))
    const form = await screen.findByRole('form', {name: 'Редактирование правила'})
    const save = button('Сохранить правило')
    expect(save.closest('header')).toContainElement(button('Отмена'))
    const viewport = form.querySelector('[data-slot="scroll-area-viewport"]')
    expect(viewport).toBeInTheDocument()
    expect(viewport).not.toContainElement(save)
    expect(
        screen
            .getByRole('complementary', {name: 'Дерево каталога'})
            .querySelector('[data-slot="scroll-area-viewport"]'),
    ).toBeInTheDocument()
    expect(save).toHaveProperty('form', form)
    expect(screen.queryByRole('textbox', {name: 'Название'})).toBeNull()
})

async function editProperties(mode: string) {
    const {user, writes, request, error, warning} = open({
        properties: true,
        oldReadback: mode === 'устаревшее чтение',
        conflict: mode === 'конфликт',
        refuseGroup: mode === 'отказ',
        wrongReply: mode === 'чужой ответ',
    })
    await user.click(await screen.findByRole('button', {name: 'Редактировать правило'}))
    await screen.findByRole('form', {name: 'Редактирование правила'})

    const title = await screen.findByRole('textbox', {name: 'Название'})
    expect(title).toHaveValue(name)
    const number = screen.getByRole('spinbutton', {name: 'Номер целевого элемента'})
    expect(number).toHaveValue(3)
    fireEvent.change(title, {target: {value: ' Износ вала '}})
    fireEvent.change(number, {target: {value: '0'}})
    await user.click(button('Сохранить правило'))
    expect(writes).toEqual([])
    fireEvent.change(number, {target: {value: '1'}})
    await user.click(screen.getByRole('combobox', {name: 'Тип'}))
    ;(await screen.findByRole('option', {name: 'Вал'})).focus()
    await user.keyboard('{Enter}')
    await user.click(button('Сохранить правило'))
    await waitFor(() =>
        expect(writes).toEqual([
            {
                catalogItemId: 460,
                sourceId: 92,
                expectedSemanticSha256: before,
                categoryId: 22,
                name: 'Износ вала',
                targetClassId: 168,
                targetNumber: 0,
            },
        ]),
    )
    return {user, request, error, title, number, warning}
}
test('сохраняет свойства существующего состояния и открывает обновлённую карточку', async () => {
    const staleKeys = [
        queryKeys.equipment.units,
        queryKeys.database.aggregate(99),
        queryKeys.home.stateGraph,
        queryKeys.home.concreteConfiguration(99),
    ]
    for (const key of staleKeys) queryClient.setQueryData(key, [])
    const {user, request} = await editProperties('запись')
    await screen.findByRole('heading', {name: 'Износ вала'})
    expect(
        request.mock.calls.filter(([cmd]) => cmd.method === apiMethods.getReferenceDefectCardRules)
            .length,
    ).toBeGreaterThan(1)
    await user.click(await screen.findByRole('button', {name: 'Редактировать правило'}))
    expect(await screen.findByRole('spinbutton', {name: 'Номер целевого элемента'})).toHaveValue(1)
    expect(screen.getByRole('textbox', {name: 'Название'})).toHaveValue('Износ вала')
    for (const key of staleKeys) expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
    expect(
        request.mock.calls.filter(([cmd]) => cmd.method === apiMethods.getReferenceDefect).length,
    ).toBeGreaterThan(1)
})
test.each(['конфликт', 'отказ', 'чужой ответ'])('сохраняет черновик свойств — %s', async (mode) => {
    const {error, title, number} = await editProperties(mode)
    await waitFor(() => expect(error).toHaveBeenCalled())
    expect(title).toHaveValue(' Износ вала ')
    expect(number).toHaveValue(1)
    expect((button('Сохранить правило') as HTMLButtonElement).disabled).toBe(mode === 'конфликт')
})

test('при конфликте редактор правила даёт одну инструкцию по обновлению', async () => {
    const {error} = await editProperties('конфликт')
    expect(await screen.findByText(/Закройте редактор и откройте его заново/)).toBeVisible()
    await waitFor(() => expect(error).toHaveBeenCalled())
    expect(error).toHaveBeenCalledWith('Не удалось сохранить состояние', {
        description: 'Справочник изменился.',
    })
})

test('закрывает редактор без ошибки, если изменились только пробелы по краям названия', async () => {
    const {user, writes, error, warning} = open({properties: true, unchangedEdit: true})
    await user.click(await screen.findByRole('button', {name: 'Редактировать правило'}))
    const title = await screen.findByRole('textbox', {name: 'Название'})
    fireEvent.change(title, {target: {value: `  ${name}  `}})
    await user.click(button('Сохранить правило'))
    await waitFor(() => expect(title).not.toBeInTheDocument())
    expect(writes).toMatchObject([{name, expectedSemanticSha256: before}])
    expect(error).not.toHaveBeenCalled()
    expect(warning).not.toHaveBeenCalled()
})

test('отмена правки возвращает сохранённые свойства без записи и не смешивает две операции', async () => {
    const {user, writes} = open({properties: true})
    await user.click(await screen.findByRole('button', {name: 'Редактировать правило'}))
    const title = await screen.findByRole('textbox', {name: 'Название'})
    fireEvent.change(title, {target: {value: 'Другое имя'}})
    expect(button('Добавить группу диагностических параметров')).toBeDisabled()
    expect(await screen.findByRole('button', {name: 'Добавить параметры'})).toBeDisabled()
    await user.click(button('Отмена'))
    expect(await screen.findByRole('heading', {name})).toBeVisible()
    await user.click(button('Редактировать правило'))
    expect(await screen.findByRole('textbox', {name: 'Название'})).toHaveValue(name)
    await user.click(button('Добавить группу диагностических параметров'))
    expect(screen.getByRole('textbox', {name: 'Название'})).toBeDisabled()
    expect(writes).toEqual([])
})

test('предупреждает, если после записи новая версия карточки не пришла при чтении', async () => {
    const {warning} = await editProperties('устаревшее чтение')
    await waitFor(() =>
        expect(warning).toHaveBeenCalledWith(expect.stringMatching(/обновить карточку/)),
    )
})
