import {expect, test} from 'vitest'

import {machinePatch} from './utils'

const before = {
    name: 'Машина',
    unitid: 'P1',
    monitoring: false,
    masterShaftNo: 1,
    maxInspectIntervalDays: 100,
    reportId: 1,
    isVertical: false,
    rootIcons: {small: null, large: {bitsBase64: 'YWJj', fileName: 'Насос.bmp'}},
}

test('игнорирует старые пиктограммы и отправляет явный выбор отчёта после переключения', () => {
    expect(machinePatch(before, structuredClone(before))).toEqual({})
    const legacy = {...before, rootIcons: {small: null, large: null}}
    expect(machinePatch(before, legacy)).toEqual({})
    expect(machinePatch(before, {...before, name: 'Машина(В)', isVertical: true})).toEqual({
        name: 'Машина(В)',
        isVertical: true,
        reportId: 1,
    })
})
