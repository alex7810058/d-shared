import {cleanup, fireEvent, render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {MemoryRouter, useLocation} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import type {CatalogItem} from '@/entities/catalog'
import {catalogsRepository, CatalogsTabs} from '@/features/catalog-tree'
import {apiIfaces, apiMethods, diezApi, queryClient} from '@/shared/api'

import {useCatalogsPage} from '../hooks/useCatalogsPage'
import {CatalogsPage} from '../ui/CatalogsPage'

afterEach(() => localStorage.clear())

function CatalogsTabScenario() {
    const {tab, setTab, selectedId, setSelectedId} = useCatalogsPage()
    const location = useLocation()
    return (
        <>
            <CatalogsTabs value={tab} onChange={setTab} />
            <output>{location.search}</output>
            <output aria-label="Выбранная запись">{selectedId ?? 'Нет'}</output>
            <button
                type="button"
                onClick={() => {
                    const ids = {
                        bearings: '123',
                        defects: '456',
                        'diagnostic-params': '789',
                        'repair-works': '1.2.3',
                    }
                    setSelectedId(ids[tab])
                }}
            >
                Выбрать запись
            </button>
        </>
    )
}

test('вкладки справочников сохраняют выбор в адресе и переключаются с клавиатуры', async () => {
    const user = userEvent.setup()
    render(
        <MemoryRouter initialEntries={['/catalogs?tab=defects&node=123']}>
            <CatalogsTabScenario />
        </MemoryRouter>,
    )
    const defects = screen.getByRole('tab', {name: 'Дефекты'})
    expect(defects).toHaveAttribute('aria-selected', 'true')
    defects.focus()
    await user.keyboard('{ArrowRight}')
    await waitFor(() =>
        expect(screen.getByRole('tab', {name: 'Диагностические параметры'})).toHaveAttribute(
            'aria-selected',
            'true',
        ),
    )
    expect(screen.getByText('?tab=diagnostic-params')).toBeVisible()
})

test('вкладка справочника переключается нажатием мыши', async () => {
    const user = userEvent.setup()
    render(
        <MemoryRouter initialEntries={['/catalogs?tab=bearings&node=123']}>
            <CatalogsTabScenario />
        </MemoryRouter>,
    )
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    await waitFor(() => expect(screen.getByText('?tab=defects')).toBeVisible())
})

test('справочник восстанавливает отдельный выбор каждой вкладки после повторного открытия', async () => {
    const user = userEvent.setup()
    const view = render(
        <MemoryRouter initialEntries={['/catalogs?tab=bearings']}>
            <CatalogsTabScenario />
        </MemoryRouter>,
    )
    await user.click(screen.getByRole('button', {name: 'Выбрать запись'}))
    await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
    await user.click(screen.getByRole('button', {name: 'Выбрать запись'}))
    await user.click(screen.getByRole('tab', {name: 'Диагностические параметры'}))
    await user.click(screen.getByRole('button', {name: 'Выбрать запись'}))
    await user.click(screen.getByRole('tab', {name: 'Рекомендации'}))
    await user.click(screen.getByRole('button', {name: 'Выбрать запись'}))
    await user.click(screen.getByRole('tab', {name: 'Подшипники'}))
    expect(screen.getByLabelText('Выбранная запись')).toHaveTextContent('123')
    view.unmount()
    render(
        <MemoryRouter initialEntries={['/catalogs?tab=defects']}>
            <CatalogsTabScenario />
        </MemoryRouter>,
    )
    expect(screen.getByLabelText('Выбранная запись')).toHaveTextContent('456')
    await user.click(screen.getByRole('tab', {name: 'Диагностические параметры'}))
    expect(screen.getByLabelText('Выбранная запись')).toHaveTextContent('789')
    await user.click(screen.getByRole('tab', {name: 'Рекомендации'}))
    expect(screen.getByLabelText('Выбранная запись')).toHaveTextContent('1.2.3')
})

test('вкладка диагностических параметров применяет поиск вместе с типом и целью', async () => {
    const locators = [{referenceParameterId: 459}]
    vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (
            command.iface === apiIfaces.hub &&
            command.method === apiMethods.getDiagnosticReferenceStateGraph
        )
            return parse({
                graphJson: JSON.stringify({
                    states: [164, 165, 165].map((targetClassId) => ({
                        targetClassId,
                        associations: [{locators}],
                    })),
                }),
            })
        throw new Error('Неожиданный запрос')
    })
    vi.spyOn(catalogsRepository, 'getCatalogs').mockResolvedValue([
        {
            id: 1,
            type: 'diag_param',
            cid: '_ALL',
            name: 'Параметры',
            description: null,
            is_editable_by_user: false,
        },
    ])
    vi.spyOn(catalogsRepository, 'getCategories').mockResolvedValue([])
    const parameter: CatalogItem = {
        id: 1,
        catalog_id: 1,
        catalog_category_id: null,
        parent_id: null,
        name: 'Амплитуда вала',
        ciid: '1',
        path: null,
        order_index: 0,
        deleted_at: null,
        details: {processor: {schemeName: 'A'}, targetEntryNumber: '4'},
    }
    vi.spyOn(catalogsRepository, 'getItemsByCatalogs').mockResolvedValue([
        parameter,
        {
            ...parameter,
            id: 2,
            ciid: '459',
            name: 'Амплитуда опоры',
            details: {processor: {scheme: 4}, targetEntryNumber: 3},
        },
        {
            ...parameter,
            id: 3,
            name: 'СКЗ вала',
            details: {processorScheme: 2, targetEntryNumber: 4},
        },
        {
            ...parameter,
            id: 4,
            name: 'Амплитуда передачи',
            details: {processorScheme: 4, targetEntryNumber: '5'},
        },
        {
            ...parameter,
            id: 5,
            name: 'Амплитуда зубчатой передачи',
            details: {processorScheme: 4, targetEntryNumber: 6},
        },
        {
            ...parameter,
            id: 6,
            name: 'СКЗ сигнала',
            details: {processorScheme: 12, targetEntryNumber: 4},
        },
        {
            ...parameter,
            id: 7,
            name: 'Пик сигнала',
            details: {processor: {schemeName: 'SignalPeak'}, targetEntryNumber: 4},
        },
        {
            ...parameter,
            id: 8,
            name: 'Амплитуда рабочего колеса',
            details: {processorScheme: 4, targetEntryNumber: 9},
        },
    ])
    try {
        localStorage.setItem('diez.catalogs.anonymous.diagnostic-params.type', 'СКЗ из сигнала')
        const user = userEvent.setup()
        render(
            <AppProviders>
                <MemoryRouter initialEntries={['/catalogs?tab=diagnostic-params']}>
                    <CatalogsPage />
                </MemoryRouter>
            </AppProviders>,
        )
        const activeTab = screen.getByRole('tab', {name: 'Диагностические параметры'})
        const panel = screen.getByRole('tabpanel', {name: 'Диагностические параметры'})
        expect(activeTab).toHaveAttribute('aria-controls', panel.id)
        expect(panel).toContainElement(await screen.findByRole('button', {name: 'СКЗ вала'}))
        for (const name of ['Муфта', 'Ременная передача', 'Опора']) {
            await user.click(screen.getByRole('combobox', {name: 'Целевой элемент'}))
            const option = await screen.findByRole('option', {name})
            option.focus()
            await user.keyboard('{Enter}')
            expect(screen.getByRole('button', {name: 'Амплитуда опоры'})).toBeVisible()
            expect(screen.queryByRole('button', {name: 'Амплитуда вала'})).toBeNull()
        }
        await user.click(screen.getByRole('combobox', {name: 'Целевой элемент'}))
        screen.getByRole('option', {name: 'Довесок'}).focus()
        await user.keyboard('{Enter}')
        expect(screen.getByText('Ничего не найдено.')).toBeInTheDocument()
        await user.click(screen.getByRole('combobox', {name: 'Целевой элемент'}))
        screen.getByRole('option', {name: 'Передача'}).focus()
        await user.keyboard('{Enter}')
        expect(screen.getByRole('button', {name: 'Амплитуда передачи'})).toBeVisible()
        expect(screen.queryByRole('button', {name: 'Амплитуда зубчатой передачи'})).toBeNull()
        await user.click(screen.getByRole('button', {name: 'Сбросить фильтры'}))
        expect(screen.getByRole('button', {name: 'СКЗ сигнала'})).toBeVisible()
        expect(screen.getByRole('button', {name: 'Пик сигнала'})).toBeVisible()
        await user.click(screen.getByRole('combobox', {name: 'Тип параметра'}))
        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
            'Все',
            'Функция параметров (U)',
            'СКЗ амплитуды',
            'Амплитуда (A)',
            'Отношение амплитуды к фону (R)',
            'Глубина модуляции (D)',
            'Сумма параметров, превысивших уставку (M)',
            'Эксцесс одного параметра над другими (Excess)',
            'Отношение амплитуды к фону для частоты скольжения (Rск)',
            'Технологические параметры',
            'Скалярные параметры',
        ])
        screen.getByRole('option', {name: 'Скалярные параметры'}).focus()
        await user.keyboard('{Enter}')
        expect(screen.getByText('Ничего не найдено.')).toBeInTheDocument()
        expect(screen.getByRole('combobox', {name: 'Тип параметра'})).toHaveTextContent(
            'Скалярные параметры',
        )
        await user.click(screen.getByRole('combobox', {name: 'Тип параметра'}))
        screen.getByRole('option', {name: 'Амплитуда (A)'}).focus()
        await user.keyboard('{Enter}')
        await user.click(screen.getByRole('combobox', {name: 'Целевой элемент'}))
        screen.getByRole('option', {name: 'Вал'}).focus()
        await user.keyboard('{Enter}')
        expect(screen.getByRole('button', {name: 'Амплитуда вала'})).toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Амплитуда опоры'})).toBeNull()
        expect(screen.queryByRole('button', {name: 'СКЗ вала'})).toBeNull()
        const search = screen.getByRole('textbox', {name: 'Поиск по диагностическим параметрам'})
        fireEvent.change(search, {target: {value: 'опоры'}})
        expect(screen.getByText('Ничего не найдено.')).toBeInTheDocument()
        await user.click(screen.getByRole('tab', {name: 'Подшипники'}))
        await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
        const defectSearch = await screen.findByRole('textbox', {name: 'Поиск по дефектам'})
        expect(screen.getByText('В этой группе нет дефектов.')).toBeVisible()
        fireEvent.change(defectSearch, {target: {value: 'трещина'}})
        expect(screen.getByText('Ничего не найдено.')).toBeVisible()
        const extra = screen.getByRole('tab', {name: 'Дополнительные'})
        extra.focus()
        await user.keyboard('{Enter}')
        expect(extra).toHaveAttribute('aria-selected', 'true')
        await user.click(screen.getByRole('tab', {name: 'Диагностические параметры'}))
        const restoredSearch = await screen.findByRole('textbox', {
            name: 'Поиск по диагностическим параметрам',
        })
        expect(restoredSearch).toHaveValue('опоры')
        expect(screen.getByRole('combobox', {name: 'Тип параметра'})).toHaveTextContent(
            'Амплитуда (A)',
        )
        expect(screen.getByRole('combobox', {name: 'Целевой элемент'})).toHaveTextContent('Вал')
        await user.click(screen.getByRole('button', {name: 'Сбросить фильтры'}))
        expect(restoredSearch).toHaveValue('')
        expect(screen.getByRole('button', {name: 'СКЗ вала'})).toBeInTheDocument()
        await user.click(screen.getByRole('tab', {name: 'Дефекты'}))
        expect(await screen.findByRole('textbox', {name: 'Поиск по дефектам'})).toHaveValue(
            'трещина',
        )
        expect(screen.getByRole('tab', {name: 'Дополнительные'})).toHaveAttribute(
            'aria-selected',
            'true',
        )
    } finally {
        cleanup()
        queryClient.clear()
        vi.restoreAllMocks()
    }
})
