import {render, screen} from '@testing-library/react'
import {expect, test} from 'vitest'

import type {CatalogItem} from '@/entities/catalog'

import {DefectPreviewForm} from './DefectPreviewForm'

const card: CatalogItem = {
    id: 10,
    catalog_id: 2,
    catalog_category_id: null,
    parent_id: null,
    ciid: 'DS-1',
    name: 'Дефект',
    details: {repairJobIds: [77]},
    deleted_at: null,
    path: null,
    order_index: 0,
}

test('для старой карточки без загруженной работы сохраняет её ID, не выдавая его за код', () => {
    render(<DefectPreviewForm inCatalogs item={card} parameters={[]} />)
    expect(screen.getByRole('cell', {name: 'ID 77'})).toBeVisible()
})

test('показывает код с завершающей точкой один раз', () => {
    const work = {...card, id: 77, ciid: '1.1.', name: '1.1. Осмотр опоры'}
    render(<DefectPreviewForm inCatalogs item={card} parameters={[]} repairWorks={[work]} />)
    expect(screen.getByRole('cell', {name: '1.1.'})).toBeVisible()
    expect(screen.getByRole('cell', {name: 'Осмотр опоры'})).toBeVisible()
})
