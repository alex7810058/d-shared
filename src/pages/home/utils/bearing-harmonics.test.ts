import {describe, expect, it} from 'vitest'

import {bearingHarmonics} from './bearing-harmonics'

describe('bearingHarmonics', () => {
    const config = {
        fulcrums: [
            {fulcrumId: 'f1', number: 1},
            {fulcrumId: 'f2', number: 2},
        ],
        bearings: [
            {id: 'slide', fulcrum: 'f1', kind: 'slide', journal_pad_cnt: 2, thrust_pad_cnt: 0},
            {
                id: 'rolling',
                fulcrum: 'f2',
                kind: 'rolling',
                catalogItemId: 7,
                d_in_mm: 180,
                d_out_mm: 380,
                d_roller_mm: 50,
                rollers_cnt: 15,
                contact_angle_deg: 14,
            },
        ],
        catalog: [{id: 7, path: 'Россия/3636'}],
    }

    it('рассчитывает частоты вкладышей только соответствующей опоры', () => {
        expect(bearingHarmonics(config, 1, 25)).toEqual([
            {bearingId: 'slide', kind: 'journal', frequencyHz: 50},
        ])
    })

    it('после смены номера обе модели остаются на той же опоре', () => {
        const changed = {
            ...config,
            fulcrums: [
                {fulcrumId: 'f1', number: 2},
                {fulcrumId: 'f2', number: 1},
            ],
            bearings: [
                {...config.bearings[0], fulcrumId: 'f1'},
                {id: 'other', kind: 'slide', fulcrumId: 'f1', journal_pad_cnt: 3},
            ],
        }
        expect(bearingHarmonics(changed, 1, 25)).toEqual([])
        expect(bearingHarmonics(changed, 2, 25)).toEqual([
            {bearingId: 'slide', kind: 'journal', frequencyHz: 50},
            {bearingId: 'other', kind: 'journal', frequencyHz: 75},
        ])
    })

    it('рассчитывает частоты качения по размерам и оборотной частоте', () => {
        const values = bearingHarmonics(config, 2, 25)
        expect(values.map((value) => value.kind)).toEqual([
            'outer',
            'inner',
            'rollers',
            'separator',
        ])
        expect(values[0]?.frequencyHz).toBeCloseTo(155.0124, 3)
        expect(values[1]?.frequencyHz).toBeCloseTo(219.9876, 3)
        expect(values[2]?.frequencyHz).toBeCloseTo(135.797, 3)
        expect(values[3]?.frequencyHz).toBeCloseTo(10.3342, 3)
    })

    it('использует готовые коэффициенты производителя с суффиксом _coef', () => {
        const coefficients = {
            ...config,
            bearings: [
                {
                    ...config.bearings[1],
                    d_in_mm: 2,
                    d_out_mm: 3,
                    d_roller_mm: 4,
                    contact_angle_deg: 0.4,
                },
            ],
            catalog: [{id: 7, path: 'Фирма_coef/модель'}],
        }
        expect(bearingHarmonics(coefficients, 2, 25).map((value) => value.frequencyHz)).toEqual([
            75, 50, 100, 10,
        ])
    })

    it('сохраняет доступные частоты при частично заполненных параметрах качения', () => {
        const [slide, rolling] = config.bearings
        const coefficients = {
            ...config,
            bearings: [slide!, {...rolling, d_out_mm: 3, d_in_mm: ''}],
            catalog: [{id: 7, path: 'Фирма_coef/модель'}],
        }
        expect(bearingHarmonics(coefficients, 2, 25).map(({kind}) => kind)).toEqual([
            'outer',
            'rollers',
            'separator',
        ])
        const geometry = {...config, bearings: [slide!, {...rolling, rollers_cnt: ''}]}
        expect(bearingHarmonics(geometry, 2, 25).map(({kind}) => kind)).toEqual([
            'rollers',
            'separator',
        ])
    })

    it('не предполагает связь при неоднозначной опоре, неизвестном каталоге или F₀', () => {
        expect(
            bearingHarmonics(
                {...config, fulcrums: [...config.fulcrums, {fulcrumId: 'other', number: 2}]},
                2,
                25,
            ),
        ).toEqual([])
        expect(bearingHarmonics({...config, catalog: []}, 2, 25)).toEqual([])
        expect(bearingHarmonics(config, 2, 0)).toEqual([])
    })

    it.each(['f2', ''])('пропускает подшипник с противоречивой ссылкой %j', (fulcrumId) => {
        const bearings = [{...config.bearings[0], fulcrumId}]
        expect(bearingHarmonics({...config, bearings}, 1, 25)).toEqual([])
        expect(bearingHarmonics({...config, bearings}, 2, 25)).toEqual([])
    })
})
