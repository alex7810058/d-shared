import {cleanup, fireEvent, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter} from 'react-router'
import {toast} from 'sonner'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import type {CatalogItem} from '@/entities/catalog'
import {catalogsRepository} from '@/features/catalog-tree'
import {apiIfaces, apiMethods, diezApi, queryClient, queryKeys} from '@/shared/api'

import {CatalogsPage} from './CatalogsPage'

const source = {
    id: 18,
    catalog_id: 1,
    catalog_category_id: 2,
    parent_id: 2,
    name: 'Штатная амплитуда вала',
    ciid: '51',
    path: null,
    order_index: 0,
    deleted_at: null,
    details: {
        processor: {scheme: '4', schemeName: 'A', flags32: '1474657'},
        targetEntryNumber: '4',
        limits: {high: {effectiveScript: '2.5 * Fo'}},
        roi: {leftBoundScript: '0', rightBoundScript: '3 * Fo'},
        model: '0',
        polynomialPower: '2',
    },
} satisfies CatalogItem

function setup(
    items: CatalogItem[] = [source],
    writeError?: Error,
    catalogEdit = false,
    refreshPublished?: boolean,
    delay?: Promise<void>,
) {
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 1,
            type: 'diag_param',
            cid: '_ALL',
            name: 'Параметры',
            description: null,
            is_editable_by_user: false,
        },
        {
            id: 3,
            type: 'repair_task',
            cid: '_ALL',
            name: 'Ремонтные работы',
            description: null,
            is_editable_by_user: false,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([])
    vi.spyOn(catalogsRepository, 'getParameterRuleTargets').mockResolvedValue(new Map())
    vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockImplementation(async () => [...items])
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.method === apiMethods.getDiagnosticUserReferenceParameterCapabilities)
            return parse({
                contractVersion: 1,
                createSupported: true,
                updateSupported: true,
                sourceRowsEditable: false,
                catalogParameterEditSupported: catalogEdit,
                userCiidPrefix: 'user-dp:',
            })
        if (catalogEdit && command.method === apiMethods.editDiagnosticReferenceParameter) {
            if (writeError) throw writeError
            const data = command.data as {itemId: number; expectedCiid: string}
            return parse({
                contractVersion: 1,
                updated: true,
                created: false,
                readbackExact: true,
                itemId: data.itemId,
                ciid: data.expectedCiid,
                refreshPublished,
            })
        }
        if (command.method !== apiMethods.putDiagnosticUserReferenceParameter)
            throw new Error('Неожиданная операция API')
        if (delay) await delay
        if (writeError) throw writeError
        const data = command.data as {
            itemId?: number
            details: {name: string}
        }
        const saved = {
            ...source,
            id: data.itemId ?? 23,
            ciid: 'user-dp:23',
            name: data.details.name,
            details: data.details,
        }
        const index = items.findIndex(({id}) => id === saved.id)
        if (index === -1) items.push(saved)
        else items[index] = saved
        return parse({
            contractVersion: 1,
            itemId: saved.id,
            ciid: saved.ciid,
            created: index === -1,
            updated: index !== -1,
            readbackExact: true,
            refreshPublished,
        })
    })
    render(
        <AppProviders>
            <MemoryRouter initialEntries={['/catalogs?tab=diagnostic-params']}>
                <CatalogsPage />
            </MemoryRouter>
        </AppProviders>,
    )
    return {user: userEvent.setup(), request}
}

afterEach(() => {
    cleanup()
    queryClient.clear()
    vi.restoreAllMocks()
    localStorage.clear()
})

test('новый параметр наследует только тип выбранной записи и сохраняет стандартные настройки', async () => {
    const peak = {
        ...source,
        name: 'Пик вала',
        details: {
            ...source.details,
            processor: {schemeName: 'SignalPeak'},
            signalAveragingCount: 12,
        },
    }
    const {user, request} = setup([peak])
    await user.click(await screen.findByRole('button', {name: peak.name}))
    await user.click(await screen.findByRole('button', {name: 'Создать новый'}))
    expectParameterFormScroll()
    const form = within(screen.getByRole('form', {name: 'Добавить диагностический параметр'}))
    expect(form.getByRole('combobox', {name: 'Тип параметра'})).toHaveTextContent('Пик из сигнала')
    expect(form.getByRole('combobox', {name: 'Целевой элемент'})).toHaveTextContent('Опора')
    expect(form.getByRole('textbox', {name: 'Название'})).toHaveValue('')
    expect(form.getByRole('textbox', {name: 'Верхняя уставка'})).toHaveValue('')
    fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {target: {value: 'Новый пик'}})
    await user.click(form.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByRole('heading', {name: 'Новый пик'})).toBeVisible()
    expect(request.mock.calls.at(-1)?.[0].data).toMatchObject({
        itemId: null,
        details: {
            processorScheme: 13,
            targetEntryNumber: 3,
            signalAveragingCount: 1,
            limits: {highScript: null},
            roi: {leftBoundScript: null, rightBoundScript: null},
        },
    })
})

function expectParameterFormScroll() {
    const fieldset = screen.getByRole('textbox', {name: 'Название'}).closest('fieldset')
    const viewport = fieldset?.closest('[data-slot="scroll-area-viewport"]')
    expect(viewport).toBeInTheDocument()
    expect(fieldset?.closest('[data-panel]')?.firstElementChild).toHaveStyle({overflow: 'clip'})
    for (const name of ['Сохранить', 'Отмена']) {
        const button = screen.getByRole('button', {name})
        expect(button).toBeVisible()
        expect(viewport).not.toContainElement(button)
        expect(button.closest('header')).toContainElement(screen.getByRole('heading', {level: 2}))
    }
}

test('секции карточки сворачиваются, а форма сохраняет значения скрытых полей', async () => {
    const {user} = setup()
    await user.click(await screen.findByRole('button', {name: source.name}))
    const threshold = screen.getByRole('button', {name: 'Задание уставки и особенности обработки'})
    expect(threshold).toHaveAttribute('aria-expanded', 'true')
    await user.click(threshold)
    expect(screen.queryByText('2.5 * Fo')).not.toBeInTheDocument()
    await user.click(threshold)
    expect(screen.getByText('2.5 * Fo')).toBeVisible()

    await user.click(screen.getByRole('button', {name: 'Создать по примеру'}))
    const form = within(screen.getByRole('form', {name: 'Создание по примеру'}))
    fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Проверка секций'},
    })
    await user.click(form.getByRole('button', {name: 'Задание уставки и особенности обработки'}))
    expect(form.queryByRole('textbox', {name: 'Верхняя уставка'})).not.toBeInTheDocument()
    await user.click(form.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() => {
        expect(screen.queryByRole('form', {name: 'Создание по примеру'})).not.toBeInTheDocument()
        expect(screen.getByText('2.5 * Fo', {selector: 'dd'})).toBeVisible()
    })
})

test('при отборе по цели дожидается правил перед сообщением о пустом списке', async () => {
    const {user} = setup()
    let resolve!: (rules: Map<number, Set<string>>) => void
    vi.mocked(catalogsRepository.getParameterRuleTargets).mockReturnValue(
        new Promise((done) => {
            resolve = done
        }),
    )
    await screen.findByRole('button', {name: source.name})
    await user.click(screen.getByRole('combobox', {name: 'Целевой элемент'}))
    screen.getByRole('option', {name: 'Передача'}).focus()
    await user.keyboard('{Enter}')
    expect(screen.queryByText('Ничего не найдено.')).toBeNull()
    expect(screen.getByText('Загрузка справочника…')).toBeVisible()
    resolve(new Map([[51, new Set(['Передача'])]]))
    expect(await screen.findByRole('button', {name: source.name})).toBeVisible()
})

test('при недоступности правил предупреждает и фильтрует по собственной цели', async () => {
    const warning = vi.spyOn(toast, 'warning')
    const {user} = setup()
    vi.mocked(catalogsRepository.getParameterRuleTargets).mockRejectedValue(new Error('Нет связи'))
    await screen.findByRole('button', {name: source.name})
    await user.click(screen.getByRole('combobox', {name: 'Целевой элемент'}))
    screen.getByRole('option', {name: 'Вал'}).focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', {name: source.name})).toBeVisible()
    expect(warning).toHaveBeenCalledWith(
        expect.stringContaining('только собственные цели'),
        expect.anything(),
    )
})

test('очистка поиска возвращает список параметров и фокус в поле', async () => {
    const {user} = setup()
    const search = screen.getByRole('textbox', {name: 'Поиск по диагностическим параметрам'})
    await screen.findByRole('button', {name: source.name})
    fireEvent.change(search, {target: {value: 'нет такого параметра'}})
    expect(screen.getByText('Ничего не найдено.')).toBeVisible()
    await user.click(screen.getByRole('button', {name: 'Очистить поиск'}))
    expect(search).toHaveValue('')
    expect(search).toHaveFocus()
    expect(screen.getByRole('button', {name: source.name})).toBeVisible()
})

test('пустое название показывает предупреждение при сохранении параметра', async () => {
    const warning = vi.spyOn(toast, 'warning')
    const {user, request} = setup()
    await user.click(await screen.findByRole('button', {name: 'Создать новый'}))
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(warning).toHaveBeenCalledWith(
        'Введите название без пробелов по краям и управляющих символов.',
    )
    expect(request).toHaveBeenCalledTimes(1)
})

test('права на создание параметров не добавляют контекстное меню ремонтным работам', async () => {
    const repair = {
        ...source,
        id: 31,
        catalog_id: 3,
        ciid: '1',
        name: '1. Осмотреть опору',
        details: null,
    }
    const {user} = setup([source, repair])
    await screen.findByRole('button', {name: 'Создать новый'})
    await user.click(screen.getByRole('tab', {name: 'Рекомендации'}))
    fireEvent.contextMenu(await screen.findByRole('button', {name: repair.name}))
    expect(screen.queryByRole('menuitem', {name: 'Создать по примеру'})).not.toBeInTheDocument()
})

test('иконка создания по примеру доступна после выбора параметра', async () => {
    const {user} = setup()
    const copy = await screen.findByRole('button', {name: 'Создать по примеру'})
    expect(copy).toBeDisabled()

    await user.click(await screen.findByRole('button', {name: source.name}))
    expect(copy).toBeEnabled()
    await user.click(copy)

    const form = within(screen.getByRole('form', {name: 'Создание по примеру'}))
    expect(form.getByRole('textbox', {name: 'Название'})).toHaveValue('')
    expect(form.getByRole('textbox', {name: 'Верхняя уставка'})).toHaveValue('2.5 * Fo')
})

test('создание по примеру берёт параметры строки под курсором и сохраняет новую запись', async () => {
    const {user, request} = setup()
    await screen.findByRole('button', {name: 'Создать новый'})
    const row = await screen.findByRole('button', {name: source.name})
    fireEvent.contextMenu(row)
    await user.click(await screen.findByRole('menuitem', {name: 'Создать по примеру'}))

    expect(screen.getByRole('textbox', {name: 'Название'})).toHaveValue('')
    const form = within(screen.getByRole('form', {name: 'Создание по примеру'}))
    expect(form.getByRole('combobox', {name: 'Целевой элемент'})).toHaveTextContent('Вал')
    expect(screen.getByRole('textbox', {name: 'Верхняя уставка'})).toHaveValue('2.5 * Fo')
    expect(screen.getByRole('textbox', {name: 'Левая граница'})).toHaveValue('0')

    const name = screen.getByRole('textbox', {name: 'Название'})
    name.focus()
    expect(name).toHaveFocus()
    await user.keyboard('Новая амплитуда')
    expect(name).toHaveValue('Новая амплитуда')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))

    await waitFor(() =>
        expect(request).toHaveBeenCalledWith(
            expect.objectContaining({
                iface: apiIfaces.hub,
                method: apiMethods.putDiagnosticUserReferenceParameter,
                data: expect.objectContaining({
                    itemId: null,
                    expectedCiid: null,
                    details: expect.objectContaining({
                        name: 'Новая амплитуда',
                        processorScheme: 4,
                        targetEntryNumber: 4,
                        flags: expect.objectContaining({units: 'Speed'}),
                        roi: {leftBoundScript: '0', rightBoundScript: '3 * Fo'},
                        limits: {highScript: '2.5 * Fo', lowScript: null},
                    }),
                }),
            }),
            expect.any(Function),
            expect.anything(),
        ),
    )
    expect(await screen.findByRole('heading', {name: 'Новая амплитуда'})).toBeVisible()
})

const scalar = {
    ...source,
    ciid: 'user-dp:23',
    name: 'Скалярный параметр',
    details: {
        contract: 'dies-user-diagnostic-parameter-v1',
        name: 'Скалярный параметр',
        processorScheme: 11,
        targetEntryNumber: 4,
        scalarParamType: 21,
        flags: {units: 'Speed', directions: ['Vert']},
        limits: {lowScript: '0', highScript: '3'},
        model: 0,
        polynomialPower: 2,
    },
} satisfies CatalogItem

const scalarLimitHint = 'Верхняя и нижняя уставки задаются при формировании измерительного маршрута'

async function chooseOption(
    user: ReturnType<typeof userEvent.setup>,
    trigger: HTMLElement,
    name: string,
) {
    trigger.focus()
    await user.keyboard('{Enter}')
    const option = await screen.findByRole('option', {name})
    option.focus()
    await user.keyboard('{Enter}')
}

test('изменение единицы скаляра сохраняет старые уставки без вывода их в справочнике', async () => {
    const {user, request} = setup([scalar])
    await user.click(await screen.findByRole('button', {name: scalar.name}))
    expect(screen.getByText(scalarLimitHint)).toBeVisible()
    expect(screen.queryByText('Верхняя уставка', {selector: 'dt'})).not.toBeInTheDocument()
    expect(screen.queryByText('Нижняя уставка', {selector: 'dt'})).not.toBeInTheDocument()

    await user.click(await screen.findByRole('button', {name: 'Редактировать'}))
    expectParameterFormScroll()
    expect(screen.getByRole('textbox', {name: 'Название'})).toHaveAttribute('readonly')
    expect(screen.getByText(scalarLimitHint)).toBeVisible()
    expect(screen.queryByRole('textbox', {name: 'Верхняя уставка'})).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox', {name: 'Нижняя уставка'})).not.toBeInTheDocument()
    const units = screen.getByRole('combobox', {name: 'Единица измерения'})
    expect(units).toHaveTextContent('Скорость')
    await chooseOption(user, units, 'Перемещение')
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByText('Перемещение', {selector: 'dd'})).toBeVisible()
    expect(request.mock.calls.at(-1)?.[0].data).toMatchObject({
        itemId: scalar.id,
        expectedCiid: scalar.ciid,
        details: {flags: {units: 'Shift'}, limits: {lowScript: '0', highScript: '3'}},
    })
})

test('копирование скаляра создаёт запись без уставок примера', async () => {
    const {user, request} = setup([scalar])
    await user.click(await screen.findByRole('button', {name: scalar.name}))
    await user.click(await screen.findByRole('button', {name: 'Создать по примеру'}))
    expect(screen.getByText(scalarLimitHint)).toBeVisible()
    fireEvent.change(screen.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Копия скаляра'},
    })
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))

    expect(await screen.findByRole('heading', {name: 'Копия скаляра'})).toBeVisible()
    expect(request.mock.calls.at(-1)?.[0].data).toMatchObject({
        itemId: null,
        details: {processorScheme: 11, limits: {lowScript: null, highScript: null}},
    })
})

test('новый скаляр не сохраняет уставку, введённую до выбора типа', async () => {
    const {user, request} = setup()
    await user.click(await screen.findByRole('button', {name: 'Создать новый'}))
    const form = within(screen.getByRole('form', {name: 'Добавить диагностический параметр'}))
    fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Новый скаляр'},
    })
    fireEvent.change(form.getByRole('textbox', {name: 'Верхняя уставка'}), {
        target: {value: '3 * Fo'},
    })
    await user.click(form.getByRole('combobox', {name: 'Тип параметра'}))
    expect(
        screen.getByRole('option', {name: 'Эксцесс одного параметра над другими (Excess)'}),
    ).toBeVisible()
    expect(
        screen.getByRole('option', {
            name: 'Отношение амплитуды к фону для частоты скольжения (Rск)',
        }),
    ).toBeVisible()
    expect(screen.getByRole('option', {name: 'СКЗ из сигнала'})).toBeInTheDocument()
    expect(screen.getByRole('option', {name: 'Пик из сигнала'})).toBeInTheDocument()
    screen.getByRole('option', {name: 'Скалярные параметры'}).focus()
    await user.keyboard('{Enter}')
    await chooseOption(user, form.getByRole('combobox', {name: 'Вид скалярного параметра'}), 'СКЗ')
    expect(form.getByText(scalarLimitHint)).toBeVisible()
    await user.click(form.getByRole('button', {name: 'Сохранить'}))

    expect(await screen.findByRole('heading', {name: 'Новый скаляр'})).toBeVisible()
    expect(request.mock.calls.at(-1)?.[0].data).toMatchObject({
        itemId: null,
        details: {processorScheme: 11, limits: {lowScript: null, highScript: null}},
    })
})

test('после конфликта ДП сохраняет черновик и исходную версию до отмены, затем показывает актуальную уставку', async () => {
    const item = {
        ...source,
        details: {
            ...source.details,
            limits: {high: {effectiveScript: ''}},
            sourceName: source.name,
            sourceId: '51',
            schemaVersion: '1',
        },
    }
    const items = [item]
    const error = vi.spyOn(toast, 'error')
    const {user, request} = setup(
        items,
        new Error('ДП изменён или удалён. Откройте его заново.'),
        true,
    )
    await user.click(await screen.findByRole('button', {name: item.name}))
    await user.click(await screen.findByRole('button', {name: 'Редактировать'}))
    const limit = () => screen.getByRole('textbox', {name: 'Верхняя уставка'})
    expect(limit()).toHaveValue('')
    fireEvent.change(limit(), {target: {value: '17'}})
    items[0] = {
        ...item,
        details: {...item.details, limits: {high: {effectiveScript: '12'}}},
    }
    for (const attempt of [1, 2]) {
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        await waitFor(() => expect(error).toHaveBeenCalledTimes(attempt))
        expect(limit()).toHaveValue('17')
        expect(request.mock.calls.at(-1)?.[0].data).toMatchObject({
            expectedDetails: item.details,
            details: {limits: {highScript: '17'}},
        })
    }
    await user.click(screen.getByRole('button', {name: 'Отмена'}))
    expect(await screen.findByText('12')).toBeVisible()
    await user.click(await screen.findByRole('button', {name: 'Редактировать'}))
    expect(limit()).toHaveValue('12')
})

test('правка штатного ДП передаёт точное имя, исходные свойства и оба идентификатора', async () => {
    const warning = vi.spyOn(toast, 'warning')
    const item = {
        ...source,
        name: 'A(Fo／3)',
        details: {...source.details, sourceName: 'A(Fo/3)', sourceId: '51', schemaVersion: '1'},
    }
    const cachedKeys = [
        queryKeys.home.archivedDiagnosis(7, 42),
        queryKeys.home.diagnosisRun(7, 42),
        queryKeys.home.trendHistory(7, '2026-01-01', '2026-02-01'),
    ]
    for (const key of cachedKeys) queryClient.setQueryData(key, {name: 'A(Fo/3)'})
    const {user, request} = setup([item], undefined, true, false)
    await user.click(await screen.findByRole('button', {name: item.name}))
    await user.click(await screen.findByRole('button', {name: 'Редактировать'}))
    const name = screen.getByRole('textbox', {name: 'Название'})
    expect(name).toHaveValue('A(Fo/3)')
    expect(name).not.toHaveAttribute('readonly')
    fireEvent.change(name, {target: {value: 'A(Fo/4)'}})
    fireEvent.change(screen.getByRole('textbox', {name: 'Верхняя уставка'}), {
        target: {value: '3 * Fo'},
    })
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(request.mock.calls.at(-1)?.[0]).toMatchObject({
            method: apiMethods.editDiagnosticReferenceParameter,
            data: {
                itemId: 18,
                expectedCiid: '51',
                expectedDetails: item.details,
                details: {name: 'A(Fo/4)', limits: {highScript: '3 * Fo'}},
            },
        }),
    )
    await waitFor(() => {
        for (const key of cachedKeys)
            expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
    })
    expect(warning).toHaveBeenCalledWith(expect.stringContaining('сервер расчёта'))
})

test.each([
    {ciid: '704', sign: '+', flags32: '921316', halfZone: true},
    {ciid: '705', sign: '-', flags32: '919268', halfZone: false},
])(
    'правка зоны штатного ДП $ciid сохраняет отдельно формулы для пика и среднего',
    async ({ciid, sign, flags32, halfZone}) => {
        const center = `Fo*Nст${sign}2*Fu`
        const item = {
            ...source,
            ciid,
            name: `R(Fзубц${sign}2Fu)`,
            details: {
                ...source.details,
                sourceId: ciid,
                sourceName: `R(Fзубц${sign}2Fu)`,
                schemaVersion: '1',
                targetEntryNumber: '10',
                processor: {scheme: '5', schemeName: 'R', flags32},
                roi: {leftBoundScript: `Fo*(Fo*Nст${sign}100)`, rightBoundScript: 'Fo/2'},
                gearMeshFrequencyScript: center,
            },
        }
        const {user, request} = setup([item], undefined, true, true)
        await user.click(await screen.findByRole('button', {name: item.name}))
        await user.click(await screen.findByRole('button', {name: 'Редактировать'}))
        const form = within(screen.getByRole('form', {name: item.name}))
        const toggle = form.getByRole('checkbox', {name: 'Задавать центр и полуширину'})
        const average = form.getByRole('checkbox', {name: 'границы определения среднего'})
        const mean = form.getByRole('textbox', {name: 'Центр диапазона определения среднего'})
        expect(toggle).toBeChecked()
        expect(mean).toHaveValue(center)
        expect(average).toHaveAttribute('aria-checked', String(halfZone))
        if (!halfZone) {
            await user.click(toggle)
            await user.click(average)
        }
        const leftBoundScript = halfZone ? center : `(${center})-Fo/2`
        const rightBoundScript = halfZone ? 'Fo/2' : `(${center})+Fo/2`
        const left = form.getByRole('textbox', {
            name: halfZone ? 'Центр зоны интереса' : 'Левая граница',
        })
        const right = form.getByRole('textbox', {
            name: halfZone ? 'Полуширина зоны интереса' : 'Правая граница',
        })
        expect(left).toHaveValue(item.details.roi.leftBoundScript)
        expect(right).toHaveValue('Fo/2')
        expect(mean).toBeEnabled()
        fireEvent.change(left, {target: {value: leftBoundScript}})
        fireEvent.change(right, {target: {value: rightBoundScript}})
        fireEvent.change(mean, {target: {value: 'Fo*Nст'}})
        if (halfZone) await user.click(average)
        await user.click(form.getByRole('button', {name: 'Сохранить'}))
        await waitFor(() =>
            expect(request.mock.calls.at(-1)?.[0]).toMatchObject({
                method: apiMethods.editDiagnosticReferenceParameter,
                data: {
                    expectedCiid: ciid,
                    expectedDetails: item.details,
                    details: {
                        processorScheme: 5,
                        flags: {
                            halfZone,
                            averageWide: !halfZone,
                            leftUseFrequency: true,
                            rightUseFrequency: true,
                        },
                        roi: {leftBoundScript, rightBoundScript},
                        gearMeshFrequencyScript: 'Fo*Nст',
                    },
                },
            }),
        )
    },
)

test('штатная карточка показывает сохранённые свойства без кнопки редактирования', async () => {
    const {user} = setup()
    await user.click(await screen.findByRole('button', {name: source.name}))
    expect(screen.queryByText('Код', {selector: 'dt'})).not.toBeInTheDocument()
    const spectrum = screen.getByRole('button', {name: 'Выбор спектральных данных'})
    expect(screen.getByText('Скорость', {selector: 'dd'})).toBeVisible()
    await user.click(spectrum)
    expect(screen.queryByText('Скорость', {selector: 'dd'})).not.toBeInTheDocument()
    expect(screen.getByText('0 Гц', {selector: 'dd'})).toBeVisible()
    expect(screen.getByText('3 * Fo Гц', {selector: 'dd'})).toBeVisible()
    expect(screen.queryByRole('button', {name: 'Редактировать'})).toBeNull()
})

test('выделяет ошибку формулы уставки и сохраняет исправленное выражение', async () => {
    const {user, request} = setup()
    await user.click(await screen.findByRole('button', {name: 'Создать новый'}))
    const form = within(screen.getByRole('form', {name: 'Добавить диагностический параметр'}))
    const limit = form.getByRole('textbox', {name: 'Верхняя уставка'}) as HTMLTextAreaElement
    fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Параметр с формулой'},
    })
    fireEvent.change(limit, {target: {value: '2 * nope'}})
    const section = form.getByRole('button', {name: 'Задание уставки и особенности обработки'})
    await user.click(section)
    expect(section).toHaveAttribute('aria-expanded', 'false')
    const sectionClick = vi.fn<() => void>()
    section.addEventListener('click', sectionClick)
    await user.click(form.getByRole('button', {name: 'Сохранить'}))
    expect(section).toHaveAttribute('aria-expanded', 'true')
    expect(sectionClick).not.toHaveBeenCalled()
    expect(limit).toHaveAttribute('aria-invalid', 'true')
    expect(limit).toHaveAccessibleDescription(/Неизвестная переменная.*позиция 5/i)
    await waitFor(() => expect(limit).toHaveFocus())
    expect(limit.value.slice(limit.selectionStart, limit.selectionEnd)).toBe('nope')
    expect(
        request.mock.calls.some(
            ([call]) => call.method === apiMethods.putDiagnosticUserReferenceParameter,
        ),
    ).toBe(false)

    fireEvent.change(limit, {target: {value: '2 * Fo'}})
    await user.click(form.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByRole('heading', {name: 'Параметр с формулой'})).toBeVisible()
    expect(request.mock.calls.at(-1)?.[0].data).toMatchObject({
        details: {limits: {highScript: '2 * Fo'}},
    })
})

test('в формуле принимает только расчётные имена ДП с точной косой чертой', async () => {
    const {user, request} = setup([
        {...source, name: 'Amp／Ref', details: {...source.details, sourceName: 'Amp/Ref'}},
        {
            ...source,
            id: 19,
            ciid: 'user-dp:19',
            name: 'User／Ref',
            details: {contract: 'dies-user-diagnostic-parameter-v1', name: 'User/Ref'},
        },
        {...source, id: 20, ciid: '14_1787823202509', name: 'ViewOnly'},
    ])
    await user.click(await screen.findByRole('button', {name: 'Создать новый'}))
    const form = within(screen.getByRole('form', {name: 'Добавить диагностический параметр'}))
    fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Уставка со ссылкой на параметр'},
    })
    const limit = form.getByRole('textbox', {name: 'Верхняя уставка'})
    for (const invalid of ['Amp／Ref', 'User／Ref', 'ViewOnly']) {
        fireEvent.change(limit, {target: {value: invalid}})
        await user.click(form.getByRole('button', {name: 'Сохранить'}))
        expect(limit).toHaveAttribute('aria-invalid', 'true')
        expect(
            request.mock.calls.some(
                ([call]) => call.method === apiMethods.putDiagnosticUserReferenceParameter,
            ),
        ).toBe(false)
    }
    fireEvent.change(limit, {target: {value: '2 * Amp/Ref[2] + User/Ref'}})
    await user.click(form.getByRole('button', {name: 'Сохранить'}))

    expect(
        await screen.findByRole('heading', {name: 'Уставка со ссылкой на параметр'}),
    ).toBeVisible()
    expect(request.mock.calls.at(-1)?.[0].data).toMatchObject({
        details: {limits: {highScript: '2 * Amp/Ref[2] + User/Ref'}},
    })
})

test.each([
    {refreshPublished: false, warnings: 1},
    {refreshPublished: true, warnings: 0},
    {refreshPublished: undefined, warnings: 0},
])(
    'сохраняет ДП и предупреждает только при ошибке уведомления, refreshPublished=$refreshPublished',
    async ({refreshPublished, warnings}) => {
        const warning = vi.spyOn(toast, 'warning')
        const success = vi.spyOn(toast, 'success')
        const {user} = setup([source], undefined, false, refreshPublished)
        await user.click(await screen.findByRole('button', {name: 'Создать новый'}))
        fireEvent.change(screen.getByRole('textbox', {name: 'Название'}), {
            target: {value: 'Мой ДП'},
        })
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        expect(await screen.findByRole('heading', {name: 'Мой ДП'})).toBeVisible()
        expect(success).toHaveBeenCalledWith('Диагностический параметр сохранён')
        expect(warning).toHaveBeenCalledTimes(warnings)
    },
)

test('вставляет знаки, переменные и функции в позицию курсора в формуле', async () => {
    const {user, request} = setup()
    await user.click(await screen.findByRole('button', {name: 'Создать новый'}))
    const form = within(screen.getByRole('form', {name: 'Добавить диагностический параметр'}))
    fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Уставка с переменной'},
    })
    const limit = form.getByRole('textbox', {name: 'Верхняя уставка'}) as HTMLTextAreaElement
    await user.click(form.getByRole('button', {name: 'Вставить в поле «Верхняя уставка»'}))
    const palette = within(screen.getByRole('dialog', {name: 'Вставка в формулу'}))
    fireEvent.change(limit, {target: {value: 'Fo2]'}})
    limit.setSelectionRange(2, 2)
    await user.click(palette.getByRole('button', {name: /Начало номера опоры/}))
    expect(limit).toHaveValue('Fo[2]')
    fireEvent.change(limit, {target: {value: '2 + 3'}})
    limit.setSelectionRange(1, 1)
    await user.click(palette.getByRole('button', {name: 'Умножение (*)'}))
    await user.click(palette.getByRole('button', {name: 'Fo'}))
    expect(limit).toHaveValue('2 * Fo + 3')
    limit.setSelectionRange(4, 6)
    await user.click(palette.getByRole('button', {name: 'Abs'}))
    expect(limit).toHaveValue('2 * Abs(Fo) + 3')
    expect(form.getByText('Fo', {selector: '[data-formula-token="variable"]'})).toBeVisible()
    expect(form.getByText('Abs', {selector: '[data-formula-token="function"]'})).toBeVisible()
    expect(form.getByText('2', {selector: '[data-formula-token="number"]'})).toBeVisible()
    await user.click(form.getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByRole('heading', {name: 'Уставка с переменной'})).toBeVisible()
    expect(request.mock.calls.at(-1)?.[0].data).toMatchObject({
        details: {limits: {highScript: '2 * Abs(Fo) + 3'}},
    })
})

test('поясняет назначение переменной и показывает пример функции при наведении', async () => {
    const {user} = setup()
    await user.click(await screen.findByRole('button', {name: 'Создать новый'}))
    const form = within(screen.getByRole('form', {name: 'Добавить диагностический параметр'}))
    await user.click(form.getByRole('button', {name: 'Вставить в поле «Верхняя уставка»'}))
    const palette = within(screen.getByRole('dialog', {name: 'Вставка в формулу'}))

    const variable = palette.getByRole('button', {name: 'Nлк'})
    await user.hover(variable)
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Число лопаток рабочего колеса')
    await user.unhover(variable)
    await user.hover(palette.getByRole('button', {name: 'Min'}))
    const tooltip = await screen.findByRole('tooltip')
    expect(tooltip).toHaveTextContent('Меньшее из двух значений')
    expect(tooltip).toHaveTextContent('Min(Fo, 120)')
    await user.click(palette.getByRole('button', {name: 'Min'}))
    expect(form.getByRole('textbox', {name: 'Верхняя уставка'})).toHaveValue('Min(, )')
})

test('карточка показывает полные подписи и состояния флажков обработки', async () => {
    const spectral = {
        ...source,
        details: {...source.details, processor: {scheme: '4', flags32: '1483361'}},
    }
    const {user} = setup([spectral])
    await user.click(await screen.findByRole('button', {name: spectral.name}))

    const checks = [
        ['не расширять зону интереса на 1 канал слева', true],
        ['не расширять зону интереса на 1 канал справа', false],
        ['границы определения среднего', false],
        ['проверка на совпадение пика с гармониками Fоб', false],
        ['учитывать соотношение R в зоне и R по всему спектру', true],
        ['не проверять порог амплитуды для параметра R', false],
    ] as const
    for (const [name, checked] of checks) {
        const checkbox = screen.getByRole('checkbox', {name})
        expect(checkbox).toBeDisabled()
        expect(checkbox).toHaveAttribute('aria-checked', String(checked))
    }
})

test.each([
    {scenario: 'без типа расчёта', details: {model: '0', processorScheme: null}},
    {scenario: 'с типом расчёта без флажков', details: {model: '0', processorScheme: 4}},
])('карточка $scenario не показывает несохранённые флажки', async ({details}) => {
    const {user} = setup([{...source, details}])
    await user.click(await screen.findByRole('button', {name: source.name}))
    const card = within(screen.getByRole('region', {name: 'Свойства записи справочника'}))
    expect(card.queryByRole('checkbox')).not.toBeInTheDocument()
})

test('снятие флажка границ среднего сохраняет остальные настройки и частоту зацепления', async () => {
    const details = {
        schemaVersion: 1,
        contract: 'dies-user-diagnostic-parameter-v1',
        name: 'Пользовательский спектральный параметр',
        processorScheme: 4,
        targetEntryNumber: 4,
        flags: {
            frequency: 'High',
            spectrumType: 'Rounded',
            directions: ['Vert', 'Axial'],
            units: 'Speed',
            temperatureUnit: 'None',
            leftUseFrequency: false,
            rightUseFrequency: true,
            halfZone: false,
            noLeftExtension: true,
            noRightExtension: false,
            averageWide: true,
            peakMatchHarmonic: true,
            ratioWide: false,
            noAmplitudeCheck: true,
        },
        limits: {highScript: '2.5 * Fo', lowScript: null},
        recursion: {subParametersScript: null, mainParameterScript: null},
        roi: {leftBoundScript: '3', rightBoundScript: '3 * Fo'},
        model: 2,
        polynomialPower: 4,
        algorithm: null,
        gearMeshFrequencyScript: 'Fзуб1',
        scalarParamType: null,
        signalAveragingCount: null,
        channelId: null,
        manualInput: false,
        techManualValue: null,
    }
    const spectral = {...source, id: 23, name: details.name, ciid: 'user-dp:23', details}
    const {user, request} = setup([spectral])
    await user.click(await screen.findByRole('button', {name: spectral.name}))
    await user.click(await screen.findByRole('button', {name: 'Редактировать'}))

    const form = within(screen.getByRole('form', {name: spectral.name}))
    const average = form.getByRole('checkbox', {name: 'границы определения среднего'})
    expect(average).toBeChecked()
    const center = form.getByRole('textbox', {name: 'Центр диапазона определения среднего'})
    expect(center).toHaveValue('Fзуб1')
    expect(center).toHaveAccessibleDescription('± 4,5·Fоб')
    expect(form.getByText('± 4,5·Fоб')).toBeVisible()
    await user.click(average)
    expect(average).not.toBeChecked()
    expect(center).toBeDisabled()
    await user.click(average)
    expect(center).toBeEnabled()
    expect(center).toHaveValue('Fзуб1')
    await user.click(average)
    await user.click(form.getByRole('button', {name: 'Сохранить'}))

    expect(await screen.findByRole('button', {name: 'Редактировать'})).toBeVisible()
    expect(screen.getByRole('checkbox', {name: 'границы определения среднего'})).not.toBeChecked()
    expect(request.mock.calls.at(-1)?.[0].data).toMatchObject({
        itemId: spectral.id,
        expectedCiid: spectral.ciid,
        details: {...details, flags: {...details.flags, averageWide: false}},
    })
})

test('снятие флажка границ среднего не позволяет сохранить новое некорректное выражение', async () => {
    const {user, request} = setup()
    await user.click(await screen.findByRole('button', {name: 'Создать новый'}))
    const form = within(screen.getByRole('form', {name: 'Добавить диагностический параметр'}))
    const average = form.getByRole('checkbox', {name: 'границы определения среднего'})
    const center = form.getByRole('textbox', {name: 'Центр диапазона определения среднего'})
    const limits = form.getByRole('button', {name: 'Задание уставки и особенности обработки'})
    const spectrum = form.getByRole('button', {name: 'Выбор спектральных данных'})
    const save = form.getByRole('button', {name: 'Сохранить'})
    fireEvent.change(form.getByRole('textbox', {name: 'Название'}), {
        target: {value: 'Параметр с центром диапазона'},
    })

    await user.click(average)
    fireEvent.change(center, {target: {value: '2 * nope'}})
    await user.click(average)
    await user.click(limits)
    await user.click(spectrum)
    expect(limits).toHaveAttribute('aria-expanded', 'false')
    expect(spectrum).toHaveAttribute('aria-expanded', 'false')
    await user.click(save)

    expect(
        request.mock.calls.some(
            ([call]) => call.method === apiMethods.putDiagnosticUserReferenceParameter,
        ),
    ).toBe(false)
    expect(center).toBeDisabled()
    expect(center).toHaveValue('2 * nope')
    expect(average).toHaveAccessibleDescription(/Неизвестная переменная.*Установите флажок/i)
    expect(limits).toHaveAttribute('aria-expanded', 'true')
    expect(spectrum).toHaveAttribute('aria-expanded', 'false')
    await waitFor(() => expect(average).toHaveFocus())

    await user.click(average)
    fireEvent.change(center, {target: {value: '2 * Fo'}})
    await user.click(average)
    await user.click(save)

    expect(await screen.findByRole('heading', {name: 'Параметр с центром диапазона'})).toBeVisible()
    expect(request.mock.calls.at(-1)?.[0].data).toMatchObject({
        details: {gearMeshFrequencyScript: '2 * Fo', flags: {averageWide: false}},
    })
})

test.each([false, true])(
    'включение границ среднего повторно проверяет сохранённый центр (флажок изначально %s)',
    async (averageWide) => {
        const parameter = {
            ...source,
            ciid: 'user-dp:18',
            details: {
                ...source.details,
                contract: 'dies-user-diagnostic-parameter-v1',
                name: source.name,
                flags: {averageWide},
                gearMeshFrequencyScript: '2 * nope',
            },
        }
        const {user, request} = setup([parameter])
        await user.click(await screen.findByRole('button', {name: parameter.name}))
        await user.click(await screen.findByRole('button', {name: 'Редактировать'}))
        const form = within(screen.getByRole('form', {name: parameter.name}))
        const average = form.getByRole('checkbox', {name: 'границы определения среднего'})
        const center = form.getByRole('textbox', {name: 'Центр диапазона определения среднего'})

        if (averageWide) await user.click(average)
        expect(center).toBeDisabled()
        await user.click(average)
        expect(center).toHaveAccessibleDescription(/Неизвестная переменная.*позиция 5/i)
        await user.click(form.getByRole('button', {name: 'Сохранить'}))

        expect(center).toHaveValue('2 * nope')
        expect(center).toHaveFocus()
        expect(center).toHaveAttribute('aria-invalid', 'true')
        expect(
            request.mock.calls.some(
                ([call]) => call.method === apiMethods.putDiagnosticUserReferenceParameter,
            ),
        ).toBe(false)
    },
)

test.each([
    {halfZone: false, leftLabel: 'Левая граница', rightLabel: 'Правая граница'},
    {halfZone: true, leftLabel: 'Центр зоны интереса', rightLabel: 'Полуширина зоны интереса'},
])(
    'сохраняет смешанные единицы зоны ($leftLabel, $rightLabel)',
    async ({halfZone, leftLabel, rightLabel}) => {
        const parameter = {
            ...source,
            ciid: 'user-dp:23',
            details: {
                contract: 'dies-user-diagnostic-parameter-v1',
                name: source.name,
                processorScheme: 4,
                targetEntryNumber: 4,
                flags: {halfZone, leftUseFrequency: false, rightUseFrequency: true},
                roi: {leftBoundScript: '4 * Fo', rightBoundScript: '5'},
            },
        }
        const {user, request} = setup([parameter])
        await user.click(await screen.findByRole('button', {name: parameter.name}))
        expect(screen.getByText('4 * Fo канал', {selector: 'dd'})).toBeVisible()
        expect(screen.getByText('5 Гц', {selector: 'dd'})).toBeVisible()

        await user.click(await screen.findByRole('button', {name: 'Редактировать'}))
        const left = screen.getByRole('textbox', {name: leftLabel})
        const right = screen.getByRole('textbox', {name: rightLabel})
        const leftInChannels = screen.getByRole('checkbox', {
            name: leftLabel + ' Выражена в каналах',
        })
        const rightInChannels = screen.getByRole('checkbox', {
            name: rightLabel + ' Выражена в каналах',
        })
        expect(leftInChannels).toBeChecked()
        expect(rightInChannels).not.toBeChecked()
        expect(left).toHaveAccessibleDescription('канал')
        expect(right).toHaveAccessibleDescription('Гц')

        await user.click(leftInChannels)
        expect(left).toHaveAccessibleDescription('Гц')
        expect(right).toHaveValue('5')
        expect(right).toHaveAccessibleDescription('Гц')

        await user.click(rightInChannels)
        expect(left).toHaveValue('4 * Fo')
        expect(left).toHaveAccessibleDescription('Гц')
        expect(right).toHaveAccessibleDescription('канал')

        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        expect(await screen.findByText('5 канал', {selector: 'dd'})).toBeVisible()
        expect(screen.getByText('4 * Fo Гц', {selector: 'dd'})).toBeVisible()
        expect(request.mock.calls.at(-1)?.[0].data).toMatchObject({
            details: {
                flags: {halfZone, leftUseFrequency: true, rightUseFrequency: false},
                roi: {leftBoundScript: '4 * Fo', rightBoundScript: '5'},
            },
        })

        await user.click(await screen.findByRole('button', {name: 'Редактировать'}))
        expect(
            screen.getByRole('checkbox', {name: leftLabel + ' Выражена в каналах'}),
        ).not.toBeChecked()
        expect(
            screen.getByRole('checkbox', {name: rightLabel + ' Выражена в каналах'}),
        ).toBeChecked()
    },
)

test.each([true, false])(
    'после смены вкладки сообщает о результате записи параметра (отказ %s)',
    async (refused) => {
        let resolve!: () => void
        const delay = new Promise<void>((done) => {
            resolve = done
        })
        const error = vi.spyOn(toast, 'error')
        const warning = vi.spyOn(toast, 'warning')
        const {user, request} = setup(
            [source],
            refused ? new Error('Доступ запрещён') : undefined,
            false,
            false,
            delay,
        )
        await user.click(await screen.findByRole('button', {name: 'Создать новый'}))
        fireEvent.change(screen.getByRole('textbox', {name: 'Название'}), {
            target: {value: 'Пробный параметр'},
        })
        await user.click(screen.getByRole('button', {name: 'Сохранить'}))
        await waitFor(() =>
            expect(request.mock.calls.at(-1)?.[0].method).toBe(
                apiMethods.putDiagnosticUserReferenceParameter,
            ),
        )
        const tab = screen.getByRole('tab', {name: 'Рекомендации'})
        await user.click(tab)
        expect(tab).toHaveAttribute('aria-selected', 'true')
        resolve()
        await waitFor(() => expect(queryClient.isMutating()).toBe(0))
        expect(tab).toHaveAttribute('aria-selected', 'true')
        const refreshWarning = expect.stringMatching(/уведомить сервер расчёта/)
        expect(error.mock.calls).toEqual(
            refused ? [['Не удалось сохранить параметр', {description: 'Доступ запрещён'}]] : [],
        )
        expect(warning.mock.calls).toEqual(refused ? [] : [[refreshWarning]])
    },
)

test('после отказа сервера форма сохраняет введённые значения', async () => {
    const error = vi.spyOn(toast, 'error')
    const {user, request} = setup([source], new Error('Доступ запрещён'))
    await user.click(await screen.findByRole('button', {name: 'Создать новый'}))
    const name = screen.getByRole('textbox', {name: 'Название'})
    fireEvent.change(name, {target: {value: 'Пробный параметр'}})
    const left = screen.getByRole('textbox', {name: 'Левая граница'})
    const leftInChannels = screen.getByRole('checkbox', {name: 'Левая граница Выражена в каналах'})
    fireEvent.change(left, {target: {value: '3'}})
    await user.click(leftInChannels)
    await user.click(screen.getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(error).toHaveBeenCalledWith('Не удалось сохранить параметр', {
            description: 'Доступ запрещён',
        }),
    )
    expect(name).toHaveValue('Пробный параметр')
    expect(left).toHaveValue('3')
    expect(left).toHaveAccessibleDescription('канал')
    expect(leftInChannels).toBeChecked()
    expect(screen.getByRole('button', {name: 'Сохранить'})).toBeEnabled()
    expect(
        request.mock.calls.filter(
            ([command]) => command.method === apiMethods.putDiagnosticUserReferenceParameter,
        ),
    ).toHaveLength(1)
})
