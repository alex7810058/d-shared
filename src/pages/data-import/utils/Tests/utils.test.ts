import {expect, test} from 'vitest'

import {getImportContext, getReceptionState} from '../utils'

test('неизвестный URL безопасен, выбор из ссылки сохраняется', () => {
    expect(getImportContext(new URLSearchParams('source=other&mode=bad&route=-3'))).toEqual({
        source: 'device',
        mode: 'routes',
        deviceId: '',
        routeId: null,
    })
    expect(
        getImportContext(new URLSearchParams('source=files&mode=routes&device=4&route=8')),
    ).toEqual({source: 'files', mode: 'routes', deviceId: '4', routeId: 8})
})

test('пустые данные, частичный ответ и неизвестное количество различимы', () => {
    const base = {
        success: true,
        noMeasuredData: false,
        measuredPointCount: 2,
        blockReasons: [],
        points: [],
    }
    expect(getReceptionState(base)).toBe('ready')
    expect(getReceptionState({...base, noMeasuredData: true, measuredPointCount: 0})).toBe('empty')
    expect(getReceptionState({...base, measuredPointCount: null})).toBe('partial')
    expect(getReceptionState({...base, success: false})).toBe('partial')
    expect(getReceptionState({...base, success: false, measuredPointCount: 0})).toBe('error')
    expect(getReceptionState({...base, blockReasons: ['Часть точек недоступна']})).toBe('partial')
})
