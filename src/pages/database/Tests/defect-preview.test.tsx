import {render, screen} from '@testing-library/react'
import {expect, test} from 'vitest'

import type {CatalogItem} from '@/entities/catalog'
import {DefectPreviewForm} from '@/features/defect-catalog/ui/DefectPreviewForm'

test('показывает правило и ремонтные работы без элементов редактирования', () => {
    const item: CatalogItem = {
        id: 1,
        catalog_id: 2,
        parent_id: null,
        catalog_category_id: null,
        name: 'Дефект',
        path: null,
        ciid: null,
        order_index: 0,
        deleted_at: null,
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
                    ],
                },
            ],
            repairJobsRaw: [{id: 9, name: 'Заменить деталь'}],
        },
    }
    render(
        <DefectPreviewForm
            item={item}
            parameters={[{...item, id: 8, ciid: 'DP1', name: 'Параметр'}]}
        />,
    )
    expect(screen.getByRole('cell', {name: 'Параметр'})).toBeInTheDocument()
    expect(screen.getByText('Заменить деталь')).toBeInTheDocument()
    expect(screen.getByText(/Отношение:/).parentElement).toHaveTextContent('Отношение: И')
    expect(screen.getByText('1')).toBeInTheDocument()
    expect(screen.getByText('2')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
})

test('показывает названия работ по строковым кодам подтверждённого правила', () => {
    const item: CatalogItem = {
        id: 1,
        catalog_id: 2,
        parent_id: null,
        catalog_category_id: null,
        name: 'Дефект',
        path: null,
        ciid: null,
        order_index: 0,
        deleted_at: null,
        details: null,
    }
    render(
        <DefectPreviewForm
            item={item}
            rule={{repairJobIds: ['R-1.', 'R-2']}}
            parameters={[]}
            repairWorks={[{...item, ciid: 'R-1', name: 'Заменить подшипник'}]}
        />,
    )
    expect(screen.getByText('Заменить подшипник')).toBeInTheDocument()
    expect(screen.getByText('R-2')).toBeInTheDocument()
})

test('карточка после переименования различает ID работы и совпадающий с ним код', () => {
    const item: CatalogItem = {
        id: 11334,
        catalog_id: 8,
        parent_id: null,
        catalog_category_id: null,
        name: 'Дефект',
        path: null,
        ciid: null,
        order_index: 0,
        deleted_at: null,
        details: {
            repairJobIds: [11344, '11344', 3527],
            repairJobsRaw: [
                {id: 11344, name: 'Прежнее название'},
                {id: 3527, name: 'Сохранённое название'},
            ],
        },
    }
    render(
        <DefectPreviewForm
            item={item}
            parameters={[]}
            repairWorks={[
                {...item, id: 11344, ciid: '15.1', name: 'Новое название'},
                {...item, id: 42, ciid: '11344', name: 'Другая работа'},
                {...item, id: 43, ciid: '3527', name: 'Чужой код'},
            ]}
        />,
    )
    expect(screen.getByText('Новое название')).toBeInTheDocument()
    expect(screen.getByText('Другая работа')).toBeInTheDocument()
    expect(screen.getByText('Сохранённое название')).toBeInTheDocument()
    expect(screen.queryByText('Прежнее название')).not.toBeInTheDocument()
    expect(screen.queryByText('Чужой код')).not.toBeInTheDocument()
})
