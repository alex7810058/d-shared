import {expect, test} from 'vitest'

import type {CatalogItemBase} from '@/entities/catalog'

import {emptyBearing, toBearingPrefill, toDetails, toDto, toFormValues} from '../model/mappers'

const rollingItem: CatalogItemBase = {
    id: 20,
    catalog_id: 1,
    parent_id: 10,
    name: 'SKF 6205',
    path: 'SKF/6205',
    details: {
        kind: 'rolling',
        d_in_mm: 25,
        d_out_mm: 52,
        d_roller_mm: 8,
        rollers_cnt: 9,
        contact_angle_deg: 0,
        type_id: 11,
    },
    order_index: 0,
    deleted_at: null,
}

test('toFormValues разворачивает rolling details в плоскую форму', () => {
    const values = toFormValues(rollingItem)
    expect(values).toMatchObject({
        name: 'SKF 6205',
        kind: 'rolling',
        d_in_mm: '25',
        d_out_mm: '52',
        d_roller_mm: '8',
        rollers_cnt: '9',
        contact_angle_deg: '0',
        type_id: '11',
    })
})

test('toFormValues для slide и для null', () => {
    const slide: CatalogItemBase = {
        ...rollingItem,
        id: 21,
        name: 'Вкладыш',
        details: {
            kind: 'slide',
            d_shaft_mm: 50,
            journal_pad_cnt: 5,
            radial_clearance_mm: 0.2,
            thrust_pad_cnt: 4,
            axial_clearance_mm: 0.15,
        },
    }
    expect(toFormValues(slide)).toMatchObject({
        kind: 'slide',
        d_shaft_mm: '50',
        journal_pad_cnt: '5',
        radial_clearance_mm: '0.2',
        thrust_pad_cnt: '4',
        axial_clearance_mm: '0.15',
    })
    expect(toFormValues(null)).toEqual(emptyBearing())
})

test('toFormValues переживает битый details', () => {
    const broken: CatalogItemBase = {...rollingItem, details: null}
    expect(toFormValues(broken)).toMatchObject({kind: 'rolling', name: 'SKF 6205'})
})

test('показывает число с десятичной запятой и сохраняет исходную запись при переименовании', () => {
    const item = {...rollingItem, details: {kind: 'rolling', d_in_mm: '30,5', d_out_mm: '52.0'}}
    const values = toFormValues(item)
    expect(values.d_in_mm).toBe('30.5')
    expect(toDto({...values, name: 'Новое имя'}, 1, 10, {selected: item}).details).toEqual(
        item.details,
    )
})

test.each([true, false])(
    'новый подшипник и копия получают происхождение текущего автора, userDefined=%s',
    (userDefined) => {
        const example = {
            ...rollingItem,
            details: {kind: 'slide', userDefined: !userDefined, journal_pad_width_mm: 12},
        }
        const values = toFormValues(example)
        const created = toDto(values, 1, 10, {userDefined})
        const copy = toDto(values, 1, 10, {userDefined, example})
        expect(created.details.userDefined).toBe(userDefined)
        expect(copy.details).toEqual({...created.details, journal_pad_width_mm: 12})
    },
)

test('предзаполнение нормализует десятичные значения с запятой и экспонентой', () => {
    const item = {
        ...rollingItem,
        details: {
            d_in_mm: ' 2,5E+1 ',
            d_out_mm: '0x34',
            d_roller_mm: '8 мм',
            rollers_cnt: ' ',
            contact_angle_deg: 0,
        },
    }
    expect(toBearingPrefill({item, firmName: 'SKF'}, 'rolling', 'SKF')).toEqual({
        d_in_mm: '25',
        contact_angle_deg: '0',
    })
})

test('toDetails отбрасывает поля другого вида', () => {
    const values = {
        ...emptyBearing(),
        kind: 'rolling' as const,
        d_in_mm: '25',
        d_out_mm: '52',
        d_shaft_mm: '999', // не должно попасть в rolling details
    }
    const details = toDetails(values)
    expect(details).toMatchObject({kind: 'rolling', d_in_mm: '25', d_out_mm: '52'})
    expect(details).not.toHaveProperty('d_shaft_mm')
})

test('toDto тримит имя и сохраняет catalog_id/parent_id', () => {
    const values = {...emptyBearing(), name: '  SKF 6205  '}
    const dto = toDto(values, 1, 10, {userDefined: true})
    expect(dto.name).toBe('SKF 6205')
    expect(dto.catalog_id).toBe(1)
    expect(dto.parent_id).toBe(10)
})
