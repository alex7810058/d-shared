import {describe, expect, it} from 'vitest'

import type {BearingHarmonicsConfiguration} from '../api/bearing-harmonics-repository'
import {getSpectrumPeakEquipment} from './spectrum-peak-equipment'

const config: BearingHarmonicsConfiguration = {
    fulcrums: [{fulcrumId: 'f', number: 7}],
    bearings: [
        {
            id: 'rolling',
            fulcrum: 'f',
            kind: 'rolling',
            catalogItemId: 7,
            d_in_mm: 6,
            d_out_mm: 5,
            d_roller_mm: 4,
            contact_angle_deg: 0.4,
        },
        {id: 'slide', fulcrum: 'f', kind: 'slide', journal_pad_cnt: 2, thrust_pad_cnt: 3},
    ],
    catalog: [{id: 7, path: 'Фирма_coef/модель'}],
    topology: {
        fulcrums: [{id: 'f', shaft: {value: 'active'}}],
        shafts: [
            {id: 'driver'},
            {id: 'active', drivingShaft: 'driver', transmission: 'gear'},
            {id: 'secondary', masterShaftId: 'active', transmissionId: 'belt'},
            {id: 'last', masterShaftId: 'active', transmissionId: 'sleeve'},
            {id: 'other', masterShaftId: 'last', transmissionId: 'unrelated'},
        ],
        transmissions: [
            {
                id: 'gear',
                type: 'gear',
                master: 'driver',
                slave: 'active',
                drivingElement: 40,
                drivenElement: 20,
            },
            {
                id: 'belt',
                kind: 'belt',
                masterShaftId: 'active',
                slaveShaftId: 'secondary',
                diamMaster: 50,
                diamSlave: 75,
            },
            {
                id: 'sleeve',
                type: 'sleeve',
                master: 'active',
                slave: 'last',
                drivingElement: '10',
            },
            {
                id: 'unrelated',
                kind: 'gear',
                masterShaftId: 'last',
                slaveShaftId: 'other',
                numMaster: 26,
                numSlave: 12,
            },
        ],
        supplements: [
            {id: 'a', shaft: 'active', type: 'anchor', kind: 'async', npoles: 3, nlamels: '12'},
            {id: 'w', shaftId: 'active', kind: 'wheel', numBlades: 9},
            {id: 'h', shaft: 'active', type: 'hammers', count: '15'},
            {id: 'o', shaftId: 'driver', kind: 'hammers', numHammers: 17},
        ],
    },
}

const axial = {pointNo: 7, direction: 4, acsMode: 1, acsType: 1, recordKind: 'vector'} as const

describe('характерные частоты оборудования в анализе пиков', () => {
    it('сохраняет порядок Legacy и использует параметры стороны, связанной с опорой', () => {
        const frequencies = getSpectrumPeakEquipment(config, axial, 10)
        const pair = ({frequencyHz, description}: (typeof frequencies)[number]) => [
            description,
            frequencyHz,
        ]
        expect(frequencies.filter(({window}) => window === 'proportional').map(pair)).toEqual([
            ['Fоп.ч.', 20],
            ['Fуп.ч.', 30],
            ['Fнаруж', 50],
            ['Fт.к', 40],
            ['Fвнут', 60],
            ['Fсеп', 4],
            ['Nл*Fo', 30],
            ['(Nл/3)*Fo', 10],
            ['Nл*Fo', 90],
            ['(Nл/3)*Fo', 30],
            ['Nл*Fo', 150],
            ['(Nл/3)*Fo', 50],
            ['Fмуф', 100],
            ['Fзуб', 200],
            ['Fзуб', 500],
        ])
        expect(frequencies.filter(({window}) => window === 'sideband').map(pair)).toContainEqual([
            '(Fсеп - Fo)',
            -6,
        ])
        expect(
            frequencies
                .filter(({window}) => window === 'sideband')
                .slice(-8)
                .map(pair),
        ).toEqual([
            ['(Fзуб - 4*Fo)', 460],
            ['(Fзуб - 3*Fo)', 470],
            ['(Fзуб - 2*Fo)', 480],
            ['(Fзуб - 1*Fo)', 490],
            ['(Fзуб + 1*Fo)', 510],
            ['(Fзуб + 2*Fo)', 520],
            ['(Fзуб + 3*Fo)', 530],
            ['(Fзуб + 4*Fo)', 540],
        ])
    })

    it('пропускает подшипники прямого радиального спектра, требующие уточнения частот', () => {
        const frequencies = getSpectrumPeakEquipment(config, {...axial, direction: 0x22}, 10)
        expect(frequencies.some(({description}) => description === 'Fоп.ч.')).toBe(false)
        expect(frequencies.some(({description}) => description === 'Fзуб')).toBe(true)
    })

    it('пропускает огибающую, неоднозначную опору и отсутствующую оборотную частоту', () => {
        expect(getSpectrumPeakEquipment(config, {...axial, acsMode: 2}, 10)).toEqual([])
        expect(getSpectrumPeakEquipment(config, axial, undefined)).toEqual([])
        expect(
            getSpectrumPeakEquipment(
                {...config, fulcrums: [...config.fulcrums, {fulcrumId: 'second', number: 7}]},
                axial,
                10,
            ),
        ).toEqual([])
    })
})
