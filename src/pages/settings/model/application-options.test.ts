import {renderHook} from '@testing-library/react'
import {expect, test} from 'vitest'

import {
    defaultHierarchy,
    defaultPrognosis,
    readApplicationSettings,
    resetAppearance,
    useInstallVibration,
} from '@/entities/application-settings'
import {readTrendPreferences, saveTrendPreferences} from '@/widgets/home-trends'

import {
    applyOptions,
    optionsForProfile,
    optionsSchema,
    readOptions,
    resetView,
} from './application-options'

test('значение из INI за пределами диалога не мешает редактировать другие настройки', () => {
    const initial = readOptions(417, false, {...defaultPrognosis, maxDepth: 365})
    const schema = optionsForProfile(initial)
    const changed = schema.parse({...initial, showSmoothed: false})
    applyOptions(417, Symbol(), initial, changed)
    expect(readApplicationSettings(417).prognosis).toBeUndefined()
    expect(
        schema.safeParse({...changed, prognosis: {...changed.prognosis, maxDepth: 201}}).success,
    ).toBe(false)
})

test('открытие и отмена не меняют предпочтения, ОК сохраняет только выбранные настройки', () => {
    const id = 408
    const session = Symbol()
    const old = {...defaultPrognosis, maxInterval: 60}
    const initial = readOptions(id, false, old)
    expect(initial.hierarchy.object).toBe(defaultHierarchy.unit)
    const draft = optionsSchema.parse(initial)
    draft.installVibration = true
    draft.prognosis.maxDepth = 120
    draft.appearance.harmonicsColor = '#ab3412'
    draft.hierarchy.house = 'Зал'
    expect(readOptions(id, false, old)).toEqual(initial)
    applyOptions(id, session, initial, draft)
    const {result} = renderHook(() => useInstallVibration(session))
    expect(result.current).toBe(true)
    const saved = readOptions(id, result.current, old)
    expect(saved).toEqual(draft)
    expect(readApplicationSettings(id).prognosis).toEqual({maxDepth: 120})
    expect(readOptions(id, false).prognosis).toEqual({...defaultPrognosis, maxDepth: 120})
    expect(readApplicationSettings(id).hierarchy.object).toEqual('Объект')
    expect(localStorage.getItem('diez.workspace.408.settings')).not.toContain('installVibration')
})

test('после сброса оператор может вернуть прежний цвет и сглаживание до ОК', () => {
    const id = 416
    const session = Symbol()
    const first = readOptions(id, false)
    applyOptions(id, session, first, {
        ...first,
        appearance: {...first.appearance, harmonicsColor: '#010203'},
    })
    const initial = readOptions(id, false)
    resetView(id)
    expect(readOptions(id, false).showSmoothed).toBe(false)
    applyOptions(id, session, initial, initial)
    expect(readOptions(id, false)).toEqual(initial)
})

test('порог работ читает числовое начало строки как в редакторе свойств Legacy', () => {
    const initial = readOptions(419, false)
    const schema = optionsForProfile(initial)
    for (const [value, expected] of [
        [' 0.83_', 0.83],
        ['0,9', 0.9],
        ['2,75', 2.75],
        ['-2.5e-1', -0.25],
        ['', 0],
        ['нет', 0],
    ] as const) {
        const {repairJobs} = schema.parse({
            ...initial,
            repairJobs: {auto: true, minPrb: value, minStrength: '3.4 балла'},
        })
        expect(repairJobs).toEqual({auto: true, minPrb: expected, minStrength: 3.4})
    }
})

test('порог работ независим от прогноза и сохраняется при выключенном подборе', () => {
    const id = 418
    const initial = readOptions(id, false)
    const defaults = {auto: false, minPrb: 0.9, minStrength: 2}
    expect(initial.repairJobs).toEqual(defaults)
    const draft = optionsSchema.parse({
        ...initial,
        repairJobs: {auto: false, minPrb: 1.5, minStrength: -1},
    })
    expect(readOptions(id, false).repairJobs).toEqual(defaults)
    applyOptions(id, Symbol(), initial, draft)
    expect(readOptions(id, false).repairJobs).toEqual(draft.repairJobs)
    expect(readApplicationSettings(id).prognosis).toBeUndefined()
    const edited = readOptions(id, false)
    applyOptions(id, Symbol(), edited, {...edited, repairJobs: {...draft.repairJobs, auto: true}})
    expect(readOptions(id, false).repairJobs.auto).toBe(true)
    expect(resetView(id).repairJobs).toEqual(defaults)
    expect(readOptions(id, false).repairJobs).toEqual(defaults)
})

test('ОК без правок не перекрашивает интерфейс и не подменяет профиль Hub', () => {
    const initial = readOptions(414, false)
    applyOptions(414, Symbol(), initial, optionsSchema.parse(initial))
    expect(readApplicationSettings(414)).toEqual({hierarchy: defaultHierarchy})
})

test('сброс вида сразу отключает сглаживание, оставляет период, выбранные ряды и настройки прогноза', () => {
    const id = 415
    const series = {
        ...readTrendPreferences(id),
        start: '2025-01-01',
        end: '2025-11-30',
        selected: ['a'],
        selectedSupports: [3],
    }
    saveTrendPreferences(id, series)
    const initial = readOptions(id, false)
    applyOptions(id, Symbol(), initial, {
        ...initial,
        prognosis: {...defaultPrognosis, maxStrength: 7},
    })
    resetView(id)
    expect(readTrendPreferences(id)).toEqual({...series, showSmoothed: false})
    expect(readApplicationSettings(id)).toMatchObject({
        appearance: resetAppearance,
        prognosis: {maxStrength: 7},
    })
    const draft = readOptions(id, false)
    applyOptions(id, Symbol(), draft, {...draft, showSmoothed: true})
    expect(readTrendPreferences(id)).toEqual(series)
})
