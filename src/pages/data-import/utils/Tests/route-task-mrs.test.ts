import {expect, test} from 'vitest'

import {decodeRouteTaskMrs, encodeRouteTaskMrs, getRouteTaskMrsFileName} from '../route-task-mrs'

test('отклоняет смешанный состав с контурной диаграммой целиком', () => {
    const bytes = new TextEncoder().encode('Task;DV8 - Pump<0>;DV9 - Motor<3 type KD>#1;')
    expect(() => decodeRouteTaskMrs(bytes)).toThrow(/контурн/i)
})

test('сохраняет и открывает смешанный состав Falcon с контуром без сохранённого маршрута', () => {
    const task = {
        name: 'Обход',
        routes: [
            {uid: 12, unitCode: 'ДВ8', measureRouteId: 31},
            {uid: 13, unitCode: 'ДВ9', kind: 'contour' as const, mode: 31 as const, pointNo: 2},
        ],
    }
    const {bytes, legacyCompatible} = encodeRouteTaskMrs(task, [
        'ДВ8 - Насос<0 тип Основной>',
        'ДВ9 - Вентилятор<3 тип КД-оп2:13>#2',
    ])
    expect(legacyCompatible).toBe(true)
    expect(decodeRouteTaskMrs(bytes, {allowContours: true})).toMatchObject({
        format: 'diezre',
        ...task,
    })
    expect(() => decodeRouteTaskMrs(bytes)).toThrow(/контурн/i)
})

test('не открывает настройки Legacy без явного разрешения', () => {
    const bytes = new TextEncoder().encode('Task;DV8 - Pump<0>;,true;1;')
    expect(decodeRouteTaskMrs(bytes)).toEqual({
        format: 'legacy',
        name: 'Task',
        routes: [{unitCode: 'DV8', type: 0}],
    })
    expect(() => decodeRouteTaskMrs(bytes, {allowLegacySettings: false})).toThrow(/настройк/i)
})

test('читает текст Legacy в Windows-1251, включая типовую строку и основной тип по умолчанию', () => {
    const bytes = Uint8Array.from(
        Buffer.from('Обход;т:А1-ДВ8 - Насос<1 тип Специальный>;А-2 - Вентилятор;', 'utf8'),
    )
    const text = new TextDecoder().decode(bytes)
    const legacy = Uint8Array.from(
        Array.from(text, (char) =>
            char === 'Ё'
                ? 0xa8
                : char === 'ё'
                  ? 0xb8
                  : char.charCodeAt(0) >= 0x410
                    ? char.charCodeAt(0) - 0x410 + 0xc0
                    : char.charCodeAt(0),
        ),
    )
    expect(decodeRouteTaskMrs(legacy)).toEqual({
        format: 'legacy',
        name: 'Обход',
        routes: [
            {unitCode: 'ДВ8', type: 1},
            {unitCode: 'А-2', type: 0},
        ],
    })
})

test('сохраняет строки Legacy перед расширением с точными ID без настройки каналов', () => {
    const task = {name: 'Обход', routes: [{uid: 12, unitCode: 'ДВ8', measureRouteId: 31}]}
    const {bytes: data, legacyCompatible} = encodeRouteTaskMrs(task, [
        'ДВ8 - Насос<0 тип Основной>',
    ])
    expect(legacyCompatible).toBe(true)
    const text = new TextDecoder('windows-1251').decode(data)
    expect(text).toMatch(/^Обход;ДВ8 - Насос<0 тип Основной>;,DIEZRE-MRS\/1:/)
    expect(text.slice(text.indexOf(','))).not.toContain(';')
    expect(decodeRouteTaskMrs(data)).toEqual({
        format: 'diezre',
        ...task,
        legacyRoutes: [{unitCode: 'ДВ8', type: 0}],
    })
})

test('сохраняет имя с разделителем и несколько вариантов одного типа в расширении', () => {
    const task = {
        name: 'Обход; ✅',
        routes: [
            {uid: 12, measureRouteId: 31},
            {uid: 12, measureRouteId: 42},
        ],
    }
    const {bytes: data, legacyCompatible} = encodeRouteTaskMrs(task)
    expect(legacyCompatible).toBe(false)
    expect(new TextDecoder('windows-1251').decode(data)).toMatch(/^Маршрут;,DIEZRE-MRS\/1:/)
    expect(decodeRouteTaskMrs(data)).toEqual({format: 'diezre', ...task})
})

test.each(['', 'Obhod;broken;', 'Obhod;U1 - Pump', 'Obhod;,DIEZRE-MRS/2:{}'])(
    'отклоняет повреждённый или неподдерживаемый файл %j',
    (text) => {
        expect(() => decodeRouteTaskMrs(new TextEncoder().encode(text))).toThrow(
            /файл|строка|список маршрутов/,
        )
    },
)

test.each([
    ['Обход', 'Обход.mrs'],
    ['Цех / насос', 'Цех _ насос.mrs'],
    ['CON', '_CON.mrs'],
    ['', 'Маршрут.mrs'],
])('предлагает допустимое имя файла для названия %j', (name, fileName) => {
    expect(getRouteTaskMrsFileName(name)).toBe(fileName)
})

test('сохраняет запятую в названии задания Legacy', () => {
    const name = 'Обход, смена 2'
    const row = 'ДВ8 - Насос<0 тип Основной>'
    const task = {name, routes: [{uid: 12, unitCode: 'ДВ8', measureRouteId: 31}]}
    const {bytes, legacyCompatible} = encodeRouteTaskMrs(task, [row])
    expect(legacyCompatible).toBe(true)
    const source = new TextDecoder('windows-1251').decode(bytes)
    expect(source).toMatch(/^Обход, смена 2;ДВ8 - Насос<0 тип Основной>;,DIEZRE-MRS\/1:/)
    expect(decodeRouteTaskMrs(bytes)).toEqual({
        format: 'diezre',
        ...task,
        legacyRoutes: [{unitCode: 'ДВ8', type: 0}],
    })
    expect(encodeRouteTaskMrs(task, ['ДВ8 - Насос, зал 2<0 тип Основной>']).legacyCompatible).toBe(
        false,
    )
})

test.each([
    'Обход;broken;',
    'Другое задание;ДВ8 - Насос<0>;',
    'Обход;ДВ9 - Насос<0>;',
    'Обход;ДВ8 - Насос<0>;ДВ9 - Насос<0>;',
])('отклоняет повреждённую или противоречивую часть Legacy %s', (prefix) => {
    const {bytes} = encodeRouteTaskMrs({
        name: 'Обход',
        routes: [{uid: 12, unitCode: 'ДВ8', measureRouteId: 31}],
    })
    const legacy = Uint8Array.from(
        Array.from(prefix, (char) => {
            const code = char.charCodeAt(0)
            return code >= 0x410 ? code - 0x410 + 0xc0 : code
        }),
    )
    const file = Uint8Array.of(...legacy, ...bytes.slice(bytes.indexOf(0x2c)))
    expect(() => decodeRouteTaskMrs(file)).toThrow(/строка маршрута|части состава/i)
})

test('отклоняет изменения типа маршрута в части Legacy после сохранения', () => {
    const task = {name: 'Обход', routes: [{uid: 12, unitCode: 'DV8', measureRouteId: 31}]}
    const {bytes} = encodeRouteTaskMrs(task, ['DV8 - Насос<0 тип Основной>'])
    const legacyTypePosition = bytes.indexOf(0x3c) + 1
    bytes[legacyTypePosition] = 0x31
    expect(() => decodeRouteTaskMrs(bytes)).toThrow(/части состава/i)
})

test('открывает ранее сохранённый .mrs с точной ссылкой и типом только в части Legacy', () => {
    const bytes = new TextEncoder().encode(
        'Obhod;DV8 - Pump<0>;,DIEZRE-MRS/1:{"name":"Obhod","routes":[{"uid":12,"unitCode":"DV8","measureRouteId":31}]}',
    )
    expect(decodeRouteTaskMrs(bytes)).toEqual({
        format: 'diezre',
        name: 'Obhod',
        routes: [{uid: 12, unitCode: 'DV8', measureRouteId: 31}],
        legacyRoutes: [{unitCode: 'DV8', type: 0}],
    })
})

test.each(['contour', 'unknown'])(
    'отклоняет строку .mrs с типом %s и ссылкой на обычный маршрут',
    (kind) => {
        const routes = [{uid: 12, measureRouteId: 31, kind, mode: 31, pointNo: 1}]
        const bytes = new TextEncoder().encode(
            'Obhod;,DIEZRE-MRS/1:' + JSON.stringify({name: 'Obhod', routes}),
        )
        expect(() => decodeRouteTaskMrs(bytes)).toThrow(/Некорректный состав/)
    },
)
