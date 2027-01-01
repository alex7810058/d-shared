import {expect, it} from 'vitest'

import {trendPlot} from './trend-plot'
import {trendDefectOptions, trendParameterOptions, trendPeriod} from './trends'

it('Запрашивает местные сутки до последней микросекунды и исключает обратный период', () => {
    const start = new Date(2026, 11, 10, 12, 0)
    const end = new Date(2026, 11, 11, 13, 30)
    expect(trendPeriod(start, end)).toEqual({
        from: new Date(2026, 11, 10).toISOString(),
        till: new Date(2026, 11, 11, 23, 59, 59).toISOString().slice(0, 19) + '.999999Z',
        valid: true,
    })
    expect(trendPeriod(end, start).valid).toBe(false)
    expect(trendPeriod(start, null).valid).toBe(false)
})

it('не сбрасывает выбор формулы при расширении периода на пропуски без единицы', () => {
    const row = {
        rowKind: 'Physical',
        name: 'В.Виброскорость/2',
        pointNo: 1,
        targetNo: 0,
        blockName: 'Привод',
        procScheme: 1,
    }
    const gaps = [null, -1, -2].map((value, index) => ({
        id: index + 1,
        date: `2026-11-2${index}T00:00:00Z`,
        legacyDParams: [{...row, value}],
    }))
    const measurement = {
        id: 4,
        date: '2026-11-23T00:00:00Z',
        legacyDParams: [{...row, unit: 'мм/с', value: 2}],
    }
    const series = trendParameterOptions([...gaps, measurement], 'Параметры U')
    expect(series).toMatchObject([
        {
            key: JSON.stringify([row.name, 1, 0, 'Привод']),
            unit: 'мм/с',
            points: [{index: 3, value: 2}],
        },
    ])
    expect(trendParameterOptions(gaps, 'Параметры U')).toMatchObject([{points: []}])
})

it('не связывает уставку с другой единицей даже при отсутствии значения в новой записи', () => {
    const row = {
        rowKind: 'Physical',
        name: 'A(Fo)',
        pointNo: 1,
        targetNo: 0,
        blockName: 'Привод',
        procScheme: 4,
    }
    const options = (unit?: string) =>
        trendParameterOptions(
            [
                {id: 1, date: '2026-11-25', legacyDParams: [{...row, unit: 'м/с²', value: 3}]},
                {id: 2, date: '2026-11-26', legacyDParams: [{...row, unit, value: null}]},
            ],
            'Параметры A',
        ).find((item) => item.unit === 'м/с²')!
    const key = JSON.stringify(['A(Fo)', 1, 0, 'Привод'])
    expect(options('мм/с').key).not.toBe(key)
    expect(options().key).toBe(key)
})

it('Разделяет значения без единицы и с разными единицами даже при совпадении времени', () => {
    const row = {
        rowKind: 'Physical',
        name: 'A(Fo)',
        pointNo: 1,
        targetNo: 0,
        blockName: 'Привод',
        procScheme: 4,
        value: 2,
    }
    const date = '2026-11-25T01:00Z'
    const runs = [
        {id: 1, date, legacyDParams: [row]},
        {id: 2, date, legacyDParams: null, trendParameters: [{...row, unit: 'м/с²', value: 3}]},
        {id: 3, date, legacyDParams: null, trendParameters: [{...row, unit: 'мм/с', value: 4}]},
        {id: 4, date, legacyDParams: [{...row, unit: '  ', value: 5}]},
        {id: 5, date, legacyDParams: null, trendParameters: [{...row, unit: 'м/с²', value: 6}]},
    ]
    const series = trendParameterOptions(runs, 'Параметры A')
    expect(series).toHaveLength(3)
    expect(new Set(series.map((item) => item.key)).size).toBe(3)
    expect(series.find((item) => item.unit === undefined)?.points).toMatchObject([
        {runId: 1, value: 2},
        {runId: 4, value: 5},
    ])
    expect(series.find((item) => item.unit === 'м/с²')?.points).toMatchObject([
        {runId: 2, value: 3},
        {runId: 5, value: 6},
    ])
    expect(series.find((item) => item.unit === 'мм/с')?.points).toMatchObject([
        {runId: 3, value: 4},
    ])
})

it('Сохраняет прежний ключ при совпадении единиц из снимка и словаря', () => {
    const row = {
        rowKind: 'Physical',
        name: 'Г.Виброскорость',
        pointNo: 1,
        targetNo: 0,
        blockName: 'Блок',
        procScheme: 2,
        value: 2,
    }
    const runs = [
        {id: 1, date: '2026-11-24', legacyDParams: [row]},
        {id: 2, date: '2026-11-25', legacyDParams: null, trendParameters: [{...row, unit: 'мм/с'}]},
    ]
    expect(trendParameterOptions(runs, 'Вибрация')).toMatchObject([
        {
            key: JSON.stringify(['Г.Виброскорость', 1, 0, 'Блок']),
            label: 'Г.Виброскорость 1-1 — Блок',
            unit: 'мм/с',
            points: [{runId: 1}, {runId: 2}],
        },
    ])
})

it('Использует снимок, точную группу вибрации и схему в нескольких группах', () => {
    const row = {
        rowKind: 'Physical',
        name: 'Новое имя',
        originalName: 'Г.Виброскорость',
        pointNo: 1,
        targetNo: 0,
        blockName: 'Дымосос',
        procScheme: 2,
        isVibration: true,
        value: 4,
    }
    const runs = [
        {
            id: 8,
            date: '2026-11-25T01:00Z',
            legacyDParams: null,
            trendParameters: [
                row,
                {...row, name: 'A(Fo)', isVibration: false, unit: 'м/с²'},
                {...row, name: 'А(Fo)', isVibration: false},
                {...row, name: 'Г.Виброскорость/2', isVibration: false},
            ],
        },
    ]
    expect(trendParameterOptions(runs, 'Вибрация')).toMatchObject([
        {name: 'Новое имя', unit: 'мм/с'},
    ])
    expect(trendParameterOptions(runs, 'Параметры A')).toMatchObject([
        {name: 'A(Fo)', unit: 'м/с²'},
    ])
    expect(trendParameterOptions(runs, 'СКЗ')).toHaveLength(4)
})

it('показывает мкм для архивных обозначений R1 и R2 виброперемещения', () => {
    const names = ['R1.Виброперемещение', 'R2.Виброперемещение']
    const runs = [
        {
            id: 1,
            date: '2025-01-01T00:00:00Z',
            legacyDParams: names.map((name) => ({
                rowKind: 'Physical',
                name,
                pointNo: 1,
                targetNo: 0,
                blockName: 'Блок',
                procScheme: 5,
                value: 2,
            })),
        },
    ]
    expect(trendParameterOptions(runs, 'Вибрация')).toEqual([])
    const rows = trendParameterOptions(runs, 'Параметры R')
    expect(rows.map(({name, unit}) => ({name, unit}))).toEqual(
        names.map((name) => ({name, unit: 'мкм'})),
    )
})

it('сохраняет порядок микросекунд до сортировки по ID в обоих рядах и на графике', () => {
    const run = (id: number, date: string) => ({
        id,
        date,
        ts: date,
        legacyDParams: [
            {
                name: 'A',
                rowKind: 'Physical',
                pointNo: 1,
                targetNo: 0,
                procScheme: 1,
                blockName: null,
                value: id,
            },
        ],
        legacyDiagnosisArchiveStates: [
            {diagnosisStateName: 'X', diagnosisStateBlockName: null, strength: id},
        ],
    })
    const runs = [
        run(15, '2026-12-10T12:58:07.123999Z'),
        run(21, '2026-12-10T12:58:07.123001Z'),
        run(12, '2026-12-10T15:58:07.123999+03:00'),
    ]
    for (const row of [
        trendParameterOptions(runs, 'Параметры A')[0]!,
        trendDefectOptions(runs)[0]!,
    ]) {
        expect(row.points.map((p) => p.runId)).toEqual([21, 12, 15])
        const xs = trendPlot([row], {width: 700, height: 300}).rows[0]!.points.map((p) => p.x)
        expect(xs[0]).toBeLessThan(xs[1]!)
        expect(xs[1]).toBeLessThan(xs[2]!)
    }
})
