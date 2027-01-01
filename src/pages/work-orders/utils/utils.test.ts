import {expect, test} from 'vitest'

import type {CatalogItem} from '@/entities/catalog'

import {orderSnapshot} from '../api/orders'
import {selectedWorks, orderDefects, orderHistory, findOrderRun} from './utils'

test('Явный номер открывает активный диагноз, совпадающие даты не определяют выбор', () => {
    const date = '2026-12-28T12:00:00Z'
    const {runs, archive} = orderHistory([
        {id: 49, date, isForecast: true},
        {id: 48, date, active: false},
        {id: 47, date, active: true},
        {id: 46, date: '2026-12-27T12:00:00Z'},
    ])
    expect(runs.map((r) => r.id)).toEqual([47, 46])
    expect(findOrderRun(runs, archive, undefined, {uid: 1, date})).toBeUndefined()
    expect(findOrderRun(runs, archive, undefined, {uid: 1, date, runId: 48})).toBeUndefined()
    expect(findOrderRun(runs, archive, undefined, {uid: 1, date, runId: 47})?.id).toBe(47)
    expect(findOrderRun(runs, archive, 46, {uid: 1, date, runId: 47})?.id).toBe(46)
})

test('У одноимённых работ явно различается происхождение, исходные строки не меняются', () => {
    const manual = {code: '1.2', name: 'Осмотр'}
    const linked = {...manual, diagnosisStateId: 21, diagnosisArchiveOrder: null}
    expect(orderSnapshot([manual, linked])).toEqual([
        {...manual, diagnosisStateId: null, diagnosisArchiveOrder: null},
        linked,
    ])
    expect(manual).not.toHaveProperty('diagnosisStateId')
})

test('из отметок справочника выбирает новые работы с учётом названия и кода', () => {
    const item: CatalogItem = {
        id: 1,
        ciid: '1.2',
        name: '1.2. Проверить зазор',
        catalog_id: 2,
        catalog_category_id: null,
        parent_id: 1,
        path: null,
        order_index: 0,
        deleted_at: null,
        details: null,
    }
    const items = [
        item,
        {...item, id: 2, name: '1.2. Заменить вал'},
        {...item, id: 3, name: 'Снять крышку'},
    ]
    expect(selectedWorks(items, new Set([1, 2]), [{code: '1.2', name: 'Проверить зазор'}])).toEqual(
        [{code: '1.2', name: 'Заменить вал'}],
    )
})

test('в наряде остаются только активные дефекты с оценкой силы и названием блока', () => {
    const defect = {
        name: 'Износ',
        strengthLevel: 2 as const,
        probability: 95,
        strength: 3,
        parameters: [],
    }
    expect(
        orderDefects({
            date: '2026-12-27',
            partial: false,
            blocks: [
                {
                    name: 'Насос',
                    defects: [
                        defect,
                        {...defect, disabled: true},
                        {...defect, strengthLevel: 0},
                        {...defect, status: 'no-data'},
                    ],
                },
            ],
        }),
    ).toEqual([{node: 'Насос', d: defect}])
})
