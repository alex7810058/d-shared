import {expect, test} from 'vitest'

import {configurationDependencies} from '../utils/configuration-dependencies'

test('обнаруживает связи вала с опорами, передачами и другими валами', () => {
    const unit = {
        shafts: [{id: 's1'}, {id: 's2', drivingShaft: 's1'}],
        fulcrums: [{id: 'f1', shaft: {value: 's1'}}],
        transmissions: [{id: 't', master: 's1'}],
    }
    expect(configurationDependencies(unit, 's1')).toEqual(
        expect.arrayContaining(['валы', 'опоры', 'передачи']),
    )
})
test('разрешает удаление независимого вала', () => {
    expect(
        configurationDependencies({shafts: [{id: 's1'}], fulcrums: [], transmissions: []}, 's1'),
    ).toEqual([])
})
