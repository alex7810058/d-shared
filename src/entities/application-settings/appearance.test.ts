import {expect, test} from 'vitest'

import {appearanceSchema, defaultAppearance, resetAppearance} from './appearance'

test('сброс сохраняет палитру и шрифт первого открытия Legacy', () => {
    expect(appearanceSchema.parse(resetAppearance)).toEqual(defaultAppearance)
    expect(resetAppearance).toMatchObject({
        spectrumBackground: '#c0dcc0',
        harmonicsColor: '#0080c0',
        fontFamily: 'Arial Cyr',
        fontSize: 10,
    })
})

test.each([
    {harmonicsColor: '#33221100'},
    {activeLabelText: 'red'},
    {fontSize: 0},
    {fontFamily: '  '},
])('отклоняет повреждённые значения профиля %o', (data) => {
    expect(appearanceSchema.safeParse({...defaultAppearance, ...data}).success).toBe(false)
})
