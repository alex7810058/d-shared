import {expect, test} from 'vitest'

import {userParameterContract, type CatalogItem} from '@/entities/catalog'

import {availableRuleParameters, selectedRuleLocators} from './utils'

test('в окно выбора попадают только параметры с однозначным кодом и расчётным номером', () => {
    const item: CatalogItem = {
        id: 21,
        catalog_id: 1,
        catalog_category_id: null,
        parent_id: null,
        name: 'A(Fo／3)',
        path: null,
        ciid: '459',
        order_index: 0,
        deleted_at: null,
        details: {sourceName: 'A(Fo/3)'},
    }
    const available = availableRuleParameters([
        item,
        {...item, id: 22, ciid: '460'},
        {...item, id: 23, ciid: '460'},
        {...item, id: 24, ciid: '25'},
        {
            ...item,
            id: 25,
            ciid: 'user-dp:25',
            details: {contract: userParameterContract, name: 'Пользовательский ДП'},
        },
        {...item, id: 26, ciid: null},
        // Дубли штатного кода не делают расчётный номер пользовательского ДП однозначным.
        {...item, id: 27, ciid: '29'},
        {...item, id: 28, ciid: '29'},
        {
            ...item,
            id: 29,
            ciid: 'user-dp:29',
            details: {contract: userParameterContract, name: 'Другой ДП'},
        },
    ])
    expect(available).toEqual([
        {
            id: 21,
            name: 'A(Fo／3)',
            referenceParameterId: 459,
            referenceParameterName: 'A(Fo/3)',
        },
    ])
})

test('переносит весь выбор в порядке отметки с первого свободного номера', () => {
    const items = [1, 2].map((id) => ({
        id,
        name: String(id),
        referenceParameterName: String(id),
        referenceParameterId: id + 10,
    }))
    const positions = {support: 2, element: 3, negated: true}
    const selected = new Set([2, 1])
    expect(selectedRuleLocators(items, selected, positions, 4)).toMatchObject([
        {
            ordinal: 4,
            referenceParameterId: 12,
            logicalFulcrumIndex: 1,
            targetNumber: 2,
            negated: true,
        },
        {
            ordinal: 5,
            referenceParameterId: 11,
            logicalFulcrumIndex: 1,
            targetNumber: 2,
            negated: true,
        },
    ])
    expect(selectedRuleLocators(items.slice(1), selected, positions, 4)).toBeUndefined()
})
