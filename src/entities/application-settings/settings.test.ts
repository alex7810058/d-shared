import {act, renderHook} from '@testing-library/react'
import {expect, test} from 'vitest'

import {defaultAppearance} from './appearance'
import {
    defaultHierarchy,
    defaultPrognosis,
    hierarchyFromFields,
    prognosisChanges,
    prognosisSchema,
    readApplicationSettings,
    saveApplicationSettings,
    useApplicationSettings,
} from './settings'
import {setInstallVibration, useInstallVibration} from './vibration'

test('профиль действует для пользователя на рабочем месте и сообщает об изменениях', () => {
    const {result} = renderHook(() =>
        useApplicationSettings(395, ({prognosis, appearance}) => ({prognosis, appearance})),
    )
    expect(result.current.prognosis).toBeUndefined()
    act(() => {
        saveApplicationSettings(395, {prognosis: {minPrb: 0}})
    })
    act(() => {
        saveApplicationSettings(395, {appearance: defaultAppearance})
    })
    expect(result.current.prognosis).toEqual({minPrb: 0})
    expect(result.current.appearance).toEqual(defaultAppearance)
    expect(readApplicationSettings(396).prognosis).toBeUndefined()
    expect(readApplicationSettings(undefined).appearance).toBeUndefined()
    expect(localStorage.getItem('diez.workspace.395.settings')).toContain('"minPrb":0')
})

test.each([undefined, 'custom'])(
    'сохраняет цвета и шрифт независимо от темы Windows %s',
    (windowStyle) => {
        const appearance = {...defaultAppearance, spectrumBackground: '#112233', fontSize: 14}
        localStorage.setItem(
            'diez.workspace.399.settings',
            JSON.stringify({appearance: {...appearance, windowStyle}}),
        )
        expect(readApplicationSettings(399).appearance).toEqual(appearance)
    },
)

test('значения прочитанного профиля сохраняются при повреждении другой части', () => {
    localStorage.setItem(
        'diez.workspace.397.settings',
        JSON.stringify({
            prognosis: {maxDepth: 201},
            hierarchy: {...defaultHierarchy, house: 'Секция'},
            installVibration: true,
        }),
    )
    expect(readApplicationSettings(397)).toEqual({
        hierarchy: {...defaultHierarchy, house: 'Секция'},
    })
    localStorage.setItem('diez.workspace.398.settings', '{')
    expect(readApplicationSettings(398).hierarchy).toEqual(defaultHierarchy)
})

test('прогноз принимает границы Legacy и сохраняет только изменённые значения', () => {
    const min = {minPrb: 0, maxStrength: 1, maxDepth: 1, maxInterval: 1}
    const max = {minPrb: 1, maxStrength: 10, maxDepth: 200, maxInterval: 200}
    expect(prognosisSchema.parse(min)).toEqual(min)
    expect(prognosisSchema.parse(max)).toEqual(max)
    for (const patch of [{minPrb: -0.1}, {maxStrength: 10.1}, {maxDepth: 2.5}, {maxInterval: 0}])
        expect(prognosisSchema.safeParse({...min, ...patch}).success).toBe(false)
    expect(prognosisChanges(undefined, max, max)).toBeUndefined()
    expect(prognosisChanges({minPrb: 1}, max, {...max, maxInterval: 90})).toEqual({
        minPrb: 1,
        maxInterval: 90,
    })
    expect(prognosisChanges(undefined, min, defaultPrognosis)).toEqual(defaultPrognosis)
})

test('привязка «Объект» замещает третью подпись, отдельное имя объекта сохраняется', () => {
    expect(
        hierarchyFromFields(defaultHierarchy, {
            plant: 'Площадка',
            house: '',
            unit: 'Линия',
            object: 'Насос',
        }),
    ).toEqual({plant: 'Площадка', house: '', unit: 'Насос', object: 'Объект'})
})

test('установка вибрации действует до снятия флажка или нового сеанса', () => {
    const session = Symbol()
    const {result, rerender} = renderHook((id: symbol | null) => useInstallVibration(id), {
        initialProps: session,
    })
    expect(result.current).toBe(false)
    act(() => setInstallVibration(session, true))
    expect(result.current).toBe(true)
    rerender(Symbol())
    expect(result.current).toBe(false)
    act(() => setInstallVibration(session, false))
    rerender(session)
    expect(result.current).toBe(false)
})
