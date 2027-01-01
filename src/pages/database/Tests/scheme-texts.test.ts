import {expect, test} from 'vitest'

import {
    setSchemeTexts,
    getSchemeTexts,
    parseSchemeRect,
    formatSchemeRect,
    removeSchemeTextPlacements,
} from '../utils/scheme-texts'

test('текст сохраняется в служебной записи без потери других данных', () => {
    const shafts = [{id: 's'}, {id: '__fp__', _fulcrum_placements: {f: {number: 1}}, custom: 5}]
    const texts = [{id: 't', text: 'Подпись', placement: {functional: '(1%, 2%)(3%, 4%)'}}]
    const updated = setSchemeTexts(shafts, texts)
    expect(getSchemeTexts(updated)).toEqual(texts)
    expect(updated[1]).toMatchObject({_fulcrum_placements: {f: {number: 1}}, custom: 5})
    expect(shafts[1]).not.toHaveProperty('_texts')
})

test('создаёт служебную запись при её отсутствии', () => {
    expect(setSchemeTexts([{id: 's'}], [{id: 't', text: 'Новая'}])).toEqual([
        {id: 's'},
        {id: '__fp__', _fulcrum_placements: {}, _texts: [{id: 't', text: 'Новая'}]},
    ])
})

test('не удаляет непонятные записи при редактировании известной пометки', () => {
    const original = [{id: '__fp__', _texts: [{id: 't', text: 'Старый'}, {custom: 'сохранить'}]}]
    const result = setSchemeTexts(original, [{id: 't', text: 'Новый'}])
    expect(result[0]?._texts).toEqual([{id: 't', text: 'Новый'}, {custom: 'сохранить'}])
})

test('координаты Vue читаются и записываются как проценты', () => {
    const rect = parseSchemeRect('(35%, 40%)(65%, 52%)')
    expect(rect).toEqual({x: 35, y: 40, width: 30, height: 12})
    expect(formatSchemeRect(rect!)).toBe('(35%, 40%)(65%, 52%)')
    expect(parseSchemeRect('(90%, 20%)(20%, 40%)')).toBeNull()
    expect(parseSchemeRect('повреждено')).toBeNull()
})

test('удаление схемы удаляет её пометки и сохраняет координаты другой схемы', () => {
    const texts = [
        {id: 'only', text: 'Удалить', placement: {functional: '(1%, 1%)(2%, 2%)'}},
        {
            id: 'both',
            text: 'Общая',
            placement: {functional: '(1%, 1%)(2%, 2%)', cinematic: '(3%, 3%)(4%, 4%)'},
        },
        {id: 'other', text: 'Другая', placement: {cinematic: '(5%, 5%)(6%, 6%)'}},
    ]
    expect(removeSchemeTextPlacements(texts, 'functional')).toEqual([
        {id: 'both', text: 'Общая', placement: {cinematic: '(3%, 3%)(4%, 4%)'}},
        texts[2],
    ])
    expect(texts[1]?.placement.functional).toBeTruthy()
})
