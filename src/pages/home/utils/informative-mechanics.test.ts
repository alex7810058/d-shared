import {describe, expect, it} from 'vitest'

import {getInformativeMechanics} from './informative-mechanics'

function configuration() {
    return {
        fulcrums: [
            {fulcrumId: 'f1', number: 1},
            {fulcrumId: 'f2', number: 2},
        ],
        topology: {
            fulcrums: [
                {id: 'f1', shaft: 's1'},
                {id: 'f2', shaft: 's2'},
            ],
            shafts: [
                {id: 's1', name: 'Ведущий', number: 1},
                {id: 's2', name: 'Ведомый', number: 2, drivingShaft: 's1', transmission: 't1'},
            ],
            transmissions: [
                {
                    id: 't1',
                    type: 'gear',
                    master: 's1',
                    slave: 's2',
                    transmissionRatio: 'by_teeth',
                    drivingElement: 20,
                    drivenElement: 40,
                },
            ],
        },
    }
}

describe('информативные частоты механики', () => {
    it('берёт ведущую и ведомую стороны передачи относительно вала опоры', () => {
        const config = configuration()
        expect(getInformativeMechanics(config, 1, 10)).toMatchObject({
            drivenShafts: [{id: 's2', frequencyHz: 5}],
            drivingGears: [{id: 't1', frequencyHz: 200}],
        })
        expect(getInformativeMechanics(config, 2, 5)).toMatchObject({
            drivingShaftHz: 10,
            drivenGearHz: 200,
            drivenShafts: [],
            drivingGears: [],
        })
    })

    it('использует явное передаточное отношение для валов, зубья — для зубцовой частоты', () => {
        const config = configuration()
        Object.assign(config.topology.transmissions[0]!, {
            transmissionRatio: 'direct',
            ratio: '0,25',
        })
        expect(getInformativeMechanics(config, 1, 10)).toMatchObject({
            drivenShafts: [{frequencyHz: 2.5}],
            drivingGears: [{frequencyHz: 200}],
        })
        expect(getInformativeMechanics(config, 2, 5)).toMatchObject({
            drivingShaftHz: 20,
            drivenGearHz: 200,
        })
    })

    it('поддерживает поля API и сохраняет имена без F₀', () => {
        const config = configuration()
        Object.assign(config.topology.shafts[1]!, {masterShaftId: 's1', transmissionId: 't1'})
        Object.assign(config.topology.transmissions[0]!, {
            masterShaftId: 's1',
            slaveShaftId: 's2',
            kind: 'gear',
            ratioSource: 'MasterSlave',
            numMaster: 20,
            numSlave: 40,
        })
        const result = getInformativeMechanics(config, 1, undefined)
        expect(result.drivenShafts).toEqual([{id: 's2', label: 'Ведомый', frequencyHz: undefined}])
        expect(result.drivingGears[0]?.frequencyHz).toBeUndefined()
    })

    it('не выводит не связанные или неоднозначно связанные передачи', () => {
        const config = configuration()
        config.topology.transmissions[0]!.slave = 'other'
        expect(getInformativeMechanics(config, 1, 10).drivingGears).toEqual([])
        expect(getInformativeMechanics(config, 2, 10).drivingShaftHz).toBeUndefined()
        config.fulcrums.push({fulcrumId: 'other', number: 1})
        expect(getInformativeMechanics(config, 1, 10)).toEqual({drivenShafts: [], drivingGears: []})
    })

    it('не использует устаревшие поля при отсутствии заданных редактором зубьев', () => {
        const config = configuration()
        Object.assign(config.topology.transmissions[0]!, {
            ratioSource: 'MasterSlave',
            numSlave: 40,
            drivenElement: 0,
        })
        expect(getInformativeMechanics(config, 1, 10).drivenShafts[0]?.frequencyHz).toBeUndefined()
    })

    it('для ременной передачи рассчитывает вал по диаметрам, но не выводит зубчатую частоту', () => {
        const config = configuration()
        Object.assign(config.topology.transmissions[0]!, {
            type: 'belt',
            diamMaster: 20,
            diamSlave: 40,
        })
        expect(getInformativeMechanics(config, 1, 10)).toMatchObject({
            drivenShafts: [{frequencyHz: 5}],
            drivingGears: [],
        })
        expect(getInformativeMechanics(config, 2, 5).drivenGearHz).toBeUndefined()
    })

    it('использует подтверждённые метаданные API при отсутствии полей режима редактора', () => {
        const config = configuration()
        Object.assign(config.topology.transmissions[0]!, {
            _dies_cpp_copy_cfg_r15d2: {
                version: 1,
                provenance: 'explicit-operator-cpp-value',
                values: {m_ratioSource: 1, m_ratioValue: 0.25},
            },
        })
        delete (config.topology.transmissions[0]! as Record<string, unknown>).transmissionRatio
        expect(getInformativeMechanics(config, 1, 10).drivenShafts[0]?.frequencyHz).toBe(2.5)
    })

    it('использует изменённые значения редактора вместо устаревших алиасов', () => {
        const config = configuration()
        Object.assign(config.topology.fulcrums[0]!, {shaftId: 'stale'})
        Object.assign(config.topology.shafts[1]!, {masterShaftId: 'stale', transmissionId: 'old'})
        const transmission = config.topology.transmissions[0]!
        Object.assign(transmission, {
            masterShaftId: 'stale',
            slaveShaftId: 'stale',
            kind: 'belt',
            numMaster: 20,
            numSlave: 40,
            ratioSource: 'MasterSlave',
            ratioValue: 0.5,
            drivingElement: 24,
        })
        expect(getInformativeMechanics(config, 1, 10)).toMatchObject({
            drivenShafts: [{frequencyHz: 6}],
            drivingGears: [{frequencyHz: 240}],
        })
        Object.assign(transmission, {transmissionRatio: 'direct', ratio: '0.25'})
        expect(getInformativeMechanics(config, 1, 10)).toMatchObject({
            drivenShafts: [{frequencyHz: 2.5}],
            drivingGears: [{frequencyHz: 240}],
        })
        Object.assign(transmission, {ratio: ''})
        expect(getInformativeMechanics(config, 1, 10).drivenShafts[0]?.frequencyHz).toBeUndefined()
    })

    it('учитывает явно удалённую связь и поддерживает записи только с полями API', () => {
        const config = configuration()
        const child = config.topology.shafts[1]!
        Object.assign(child, {drivingShaft: null, masterShaftId: 's1', transmissionId: 't1'})
        expect(getInformativeMechanics(config, 1, 10).drivenShafts).toEqual([])
        delete (child as Record<string, unknown>).drivingShaft
        delete (child as Record<string, unknown>).transmission
        const transmission = config.topology.transmissions[0]! as Record<string, unknown>
        Object.assign(transmission, {
            masterShaftId: 's1',
            slaveShaftId: 's2',
            kind: 'gear',
            ratioSource: 'MasterSlave',
            numMaster: 20,
            numSlave: 40,
        })
        for (const key of [
            'master',
            'slave',
            'type',
            'transmissionRatio',
            'drivingElement',
            'drivenElement',
        ])
            delete transmission[key]
        expect(getInformativeMechanics(config, 1, 10)).toMatchObject({
            drivenShafts: [{frequencyHz: 5}],
            drivingGears: [{frequencyHz: 200}],
        })
    })
})
