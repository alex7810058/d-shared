import {expect, test} from 'vitest'

import {parseCatalogs, parseCategories, parseItems, parseItemBases} from '../model/parsers'

test('parseCatalogs принимает строки и булевы is_editable_by_user', () => {
    const result = parseCatalogs({
        rows: [
            {
                id: 1,
                type: 'bearing',
                cid: null,
                name: 'Подшипники',
                description: null,
                is_editable_by_user: true,
            },
            {
                id: 2,
                type: 'diag_state',
                cid: 'X_DS_MAIN',
                name: 'Дефекты',
                description: null,
                is_editable_by_user: 'false',
            },
        ],
    })
    expect(result).toHaveLength(2)
    expect(result[1]).toMatchObject({
        id: 2,
        type: 'diag_state',
        cid: 'X_DS_MAIN',
        is_editable_by_user: false,
    })
})

test('parseCatalogs отклоняет запись без id', () => {
    expect(() => parseCatalogs({rows: [{type: 'bearing'}]})).toThrow(/catalog\[0\]\.id/)
})

test('parseCategories проверяет nullable parent_id и deleted_at', () => {
    const result = parseCategories([
        {
            id: 10,
            catalog_id: 1,
            parent_id: null,
            name: 'Фирма',
            path: null,
            ciid: null,
            order_index: 0,
            deleted_at: null,
        },
        {
            id: 11,
            catalog_id: 1,
            parent_id: 10,
            name: 'Тип',
            path: '/x',
            ciid: '1.1',
            order_index: 1,
            deleted_at: 'date',
        },
    ])
    expect(result[0]).toMatchObject({id: 10, parent_id: null})
    expect(result[1]).toMatchObject({id: 11, parent_id: 10, deleted_at: 'date'})
})

test('parseCategories нормализует отсутствующие и false-поля в null', () => {
    const result = parseCategories([
        {id: 10, catalog_id: 1, parent_id: false, name: 'Фирма', order_index: 0},
    ])
    expect(result[0]).toMatchObject({
        id: 10,
        parent_id: null,
        path: null,
        ciid: null,
        deleted_at: null,
    })
})

test('parseItems разбирает details из строки и объекта', () => {
    const result = parseItems([
        {
            id: 20,
            catalog_id: 2,
            catalog_category_id: 10,
            parent_id: 10,
            name: 'A',
            path: null,
            ciid: null,
            details: '{"kind":"rolling"}',
            order_index: 0,
            deleted_at: null,
        },
        {
            id: 21,
            catalog_id: 2,
            catalog_category_id: 10,
            parent_id: 10,
            name: 'B',
            path: null,
            ciid: null,
            details: {kind: 'slide'},
            order_index: 1,
            deleted_at: null,
        },
    ])
    expect(result[0]?.details).toEqual({kind: 'rolling'})
    expect(result[1]?.details).toEqual({kind: 'slide'})
})

test('parseItems терпит details = null и отсутствующее поле', () => {
    const result = parseItems([
        {id: 20, catalog_id: 2, name: 'A', details: null, order_index: 0},
        {id: 21, catalog_id: 2, name: 'B', order_index: 1},
    ])
    expect(result[0]?.details).toBeNull()
    expect(result[1]?.details).toBeNull()
})

test('parseItems отклоняет битый JSON в details', () => {
    expect(() =>
        parseItems([
            {
                id: 20,
                catalog_id: 2,
                catalog_category_id: 10,
                parent_id: 10,
                name: 'A',
                path: null,
                ciid: null,
                details: '{bad',
                order_index: 0,
                deleted_at: null,
            },
        ]),
    ).toThrow(/details/)
})

test('parseItemBases принимает подшипник (details — объект) и тип (details = null)', () => {
    const result = parseItemBases([
        {
            id: 1,
            catalog_id: 1,
            parent_id: 10,
            name: 'SKF 6205',
            path: 'SKF/6205',
            details: {kind: 'rolling'},
            order_index: 0,
            deleted_at: null,
        },
        {id: 2, catalog_id: 1, parent_id: 10, name: 'Шариковый', details: null, order_index: 1},
    ])
    expect(result[0]).toMatchObject({id: 1, parent_id: 10, name: 'SKF 6205'})
    expect(result[1]).toMatchObject({id: 2, name: 'Шариковый', details: null})
})

test('parseItemBases нормализует отсутствующие поля в null', () => {
    const result = parseItemBases([
        {id: 1, catalog_id: 2, name: 'SKF 6205', details: {kind: 'rolling'}, order_index: 0},
    ])
    expect(result[0]).toMatchObject({
        id: 1,
        name: 'SKF 6205',
        parent_id: null,
        path: null,
        deleted_at: null,
    })
})

test('parseItemBases приводит строковый parent_id к числу', () => {
    const result = parseItemBases([
        {
            id: 1,
            catalog_id: 2,
            parent_id: '10',
            name: 'SKF 6205',
            details: {kind: 'rolling'},
            order_index: 0,
        },
    ])
    expect(result[0]?.parent_id).toBe(10)
})
