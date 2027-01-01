import {expect, test} from 'vitest'

import type {CatalogCategory, CatalogItem, CatalogItemBase} from '@/entities/catalog'

import {
    buildBearingTree,
    buildDiagnosticParamsTree,
    buildRepairWorksTree,
} from '../model/build-tree'

const cat = (over: Partial<CatalogCategory>): CatalogCategory => ({
    id: 0,
    catalog_id: 1,
    parent_id: null,
    name: '',
    path: null,
    ciid: null,
    order_index: 0,
    deleted_at: null,
    ...over,
})

const base = (over: Partial<CatalogItemBase>): CatalogItemBase => ({
    id: 0,
    catalog_id: 1,
    parent_id: null,
    name: '',
    path: null,
    details: null,
    order_index: 0,
    deleted_at: null,
    ...over,
})

const item = (over: Partial<CatalogItem>): CatalogItem => ({
    id: 0,
    catalog_id: 1,
    catalog_category_id: null,
    parent_id: null,
    name: '',
    path: null,
    ciid: null,
    details: null,
    order_index: 0,
    deleted_at: null,
    ...over,
})

// ---------- bearings ----------

test('buildBearingTree показывает вложенную категорию и помещает модель внутрь', () => {
    const categories = [cat({id: 10, name: 'SKF'}), cat({id: 11, name: 'Тип', parent_id: 10})]
    const items = [
        base({id: 20, parent_id: 11, name: '6205'}),
        base({id: 21, parent_id: 10, name: '6305'}),
    ]
    const result = buildBearingTree(categories, items)
    expect(result.partial).toBe(false)
    expect(result.nodes).toHaveLength(1)
    expect(result.nodes[0]?.name).toBe('SKF')
    expect(result.nodes[0]?.children.map((c) => c.name)).toEqual(['Тип', '6305'])
    expect(result.nodes[0]?.children[0]).toMatchObject({
        kind: 'folder',
        bearingCategoryId: 11,
        children: [{name: '6205'}],
    })
    expect(result.nodes[0]?.itemCount).toBe(2)
})

test('buildBearingTree сохраняет прежнюю группировку по type_id', () => {
    const result = buildBearingTree(
        [cat({id: 10, name: 'SKF'})],
        [
            base({id: 11, parent_id: 10, name: 'Вид'}),
            base({id: 12, parent_id: 10, name: 'Модель', details: {type_id: '11'}}),
        ],
    )
    expect(result.nodes[0]?.children).toMatchObject([
        {kind: 'folder', bearingTypeId: 11, children: [{name: 'Модель'}]},
    ])
})

test.each([11, 12])('buildBearingTree различает одноимённые папку и вид %i', (typeId) => {
    const result = buildBearingTree(
        [cat({id: 10, name: 'SKF'}), cat({id: 11, parent_id: 10, name: 'Шариковые'})],
        [
            base({id: typeId, parent_id: 10, name: 'Шариковые'}),
            base({id: 20, parent_id: 11, name: 'Без вида', details: {kind: 'rolling'}}),
            base({id: 21, parent_id: 11, name: 'С видом', details: {type_id: String(typeId)}}),
        ],
    )
    expect(result.nodes[0]?.children).toMatchObject([
        {bearingCategoryId: 11, children: [{id: '20'}]},
        {bearingTypeId: typeId, children: [{id: '21'}]},
    ])
})

test('buildBearingTree различает фирму с нулевым родителем и модель с таким же ID', () => {
    const result = buildBearingTree(
        [cat({id: 10, parent_id: 0, name: 'SKF'})],
        [base({id: 10, parent_id: 10, name: '6205'})],
    )
    expect(result.partial).toBe(false)
    expect(result.nodes).toMatchObject([{id: 'bearing-folder:10', children: [{id: '10'}]}])
})

test('buildBearingTree помечает partial, если у подшипника нет фирмы', () => {
    const result = buildBearingTree(
        [cat({id: 10, name: 'SKF'})],
        [base({id: 20, parent_id: 99, name: '6205'})],
    )
    expect(result.partial).toBe(true)
    expect(result.nodes).toHaveLength(1)
    expect(result.nodes[0]?.children).toHaveLength(0)
})

test('buildBearingTree защищён от цикла в parent_id', () => {
    const categories = [
        cat({id: 10, name: 'A', parent_id: 11}),
        cat({id: 11, name: 'B', parent_id: 10}),
    ]
    const result = buildBearingTree(categories, [base({id: 20, parent_id: 10, name: 'X'})])
    expect(result.partial).toBe(true)
})

// ---------- repair works ----------

test('buildRepairWorksTree строит дерево по dotted ciid', () => {
    const categories = [
        cat({id: 1, name: 'Раздел 1', ciid: '1'}),
        cat({id: 2, name: 'Раздел 1.1', ciid: '1.1'}),
    ]
    const items = [
        item({id: 20, name: 'Работа 1.1.1', ciid: '1.1.1'}),
        item({id: 21, name: 'Работа 1.1.2', ciid: '1.1.2'}),
    ]
    const result = buildRepairWorksTree(categories, items)
    expect(result.nodes).toHaveLength(1)
    const root = result.nodes[0]!
    expect(root.name).toBe('Раздел 1')
    expect(root.children[0]?.name).toBe('Раздел 1.1')
    expect(root.children[0]?.children.map((c) => c.name)).toEqual(['Работа 1.1.1', 'Работа 1.1.2'])
    expect(root.itemCount).toBe(2)
})

test('buildRepairWorksTree создаёт промежуточные узлы без собственной записи', () => {
    const result = buildRepairWorksTree([], [item({id: 20, name: 'Работа', ciid: '1.2.3'})])
    expect(result.nodes).toHaveLength(1)
    expect(result.nodes[0]?.name).toBe('1')
    expect(result.nodes[0]?.children[0]?.name).toBe('2')
    expect(result.nodes[0]?.children[0]?.children[0]?.name).toBe('Работа')
})

test('buildRepairWorksTree отбрасывает записи без ciid', () => {
    const result = buildRepairWorksTree([cat({id: 1, name: 'X'})], [item({id: 20, name: 'Y'})])
    expect(result.nodes).toHaveLength(0)
})

// ---------- diagnostic params ----------

test('buildDiagnosticParamsTree возвращает плоский список', () => {
    const items = [
        item({id: 20, name: 'СКЗ', order_index: 2}),
        item({id: 21, name: 'Амплитуда', order_index: 1}),
    ]
    const result = buildDiagnosticParamsTree(items)
    expect(result.nodes.map((n) => n.name)).toEqual(['Амплитуда', 'СКЗ'])
    expect(result.partial).toBe(false)
})
