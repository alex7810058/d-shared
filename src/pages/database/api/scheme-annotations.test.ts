import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {saveSchemeAnnotation} from './scheme-annotations'

const placement = {
    functional: '(10%,10%)(20%,20%)',
    notes: {functional: {dx: 9, dy: 7}, cinematic: {dx: 2, dy: 8}},
}
const marker = {
    id: '__fp__',
    _texts: [
        {id: 'a', text: 'Исходный', placement},
        {id: 'b', text: 'Второй'},
    ],
    _fulcrum_placements: {f: {number: 1, placement}},
}
const unit = {
    id: 12,
    name: 'Агрегат',
    deleted_at: null,
    blocks: [],
    fulcrums: [
        {id: 'f', number: 1},
        {id: 'g', number: 2, placement},
    ],
    transmissions: [],
    shafts: [{id: 's'}, marker],
}

afterEach(() => vi.restoreAllMocks())

function api(accept = true) {
    let shafts = unit.shafts
    return vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.getList) return parse([{...unit, shafts}])
        if (args.method !== apiMethods.update) throw Error('Лишний запрос')
        expect(args.iface).toBe(apiIfaces.unit)
        expect(Object.keys(args.data as object).sort()).toEqual(['id', 'shafts'])
        if (accept) shafts = JSON.parse((args.data as {shafts: string}).shafts)
        return parse({id: 12})
    })
}

test('при смене сеанса за время чтения не отправляет запись с новым токеном', async () => {
    const request = api()
    let active = true
    const saved = saveSchemeAnnotation(12, {kind: 'text', id: 'b', text: 'Другой'}, () => active)
    active = false
    await expect(saved).rejects.toThrow('Сессия завершена.')
    expect(request).toHaveBeenCalledTimes(1)
})

test('Сохраняет линию для одного вида схемы, сохраняя смещения и текст', async () => {
    api()
    const saved = await saveSchemeAnnotation(12, {
        kind: 'note',
        id: 'f',
        scheme: 'functional',
        showArrow: false,
    })
    expect(saved.shafts).toEqual([
        {id: 's'},
        {
            ...marker,
            _fulcrum_placements: {
                f: {
                    number: 1,
                    placement: {
                        ...placement,
                        notes: {...placement.notes, functional: {dx: 9, dy: 7, showArrow: false}},
                    },
                },
            },
        },
    ])
})
test('Правка текста сохраняет соседний текст и опоры, проверяет повторное чтение', async () => {
    api()
    const saved = await saveSchemeAnnotation(12, {kind: 'text', id: 'a', text: 'Новый'})
    expect(saved.shafts).toEqual([
        {id: 's'},
        {
            ...marker,
            _texts: [
                {id: 'a', text: 'Новый', placement},
                {id: 'b', text: 'Второй'},
            ],
        },
    ])
})
test('Не подтверждает изменение, если сервер вернул прежний текст', async () => {
    api(false)
    await expect(saveSchemeAnnotation(12, {kind: 'text', id: 'b', text: 'Замена'})).rejects.toThrow(
        'Сервер не подтвердил изменение пометки на схеме.',
    )
})

const arrows = [
    {kind: 'note', id: 'f', scheme: 'functional', showArrow: false},
    {kind: 'note', id: 'g', scheme: 'functional', showArrow: false},
] as const

test('записывает все изменённые линии одним запросом, сохраняя смещения', async () => {
    const request = api()
    const saved = await saveSchemeAnnotation(12, arrows)
    expect(request.mock.calls.map(([args]) => args.method)).toEqual([
        apiMethods.getList,
        apiMethods.update,
        apiMethods.getList,
    ])
    const notes = {functional: {dx: 9, dy: 7, showArrow: false}, cinematic: {dx: 2, dy: 8}}
    expect(saved.shafts[1]).toMatchObject({
        _fulcrum_placements: {f: {placement: {notes}}, g: {placement: {notes}}},
        _texts: marker._texts,
    })
})

test('при исчезновении второй опоры не записывает и первую', async () => {
    const request = api()
    await expect(
        saveSchemeAnnotation(12, [arrows[0], {...arrows[1], id: 'removed'}]),
    ).rejects.toThrow('Не удалось однозначно определить пометку')
    expect(request).toHaveBeenCalledTimes(1)
})

test('проверяет каждую линию в ответе после записи', async () => {
    api(false)
    await expect(
        saveSchemeAnnotation(12, [{...arrows[0], showArrow: true}, arrows[1]]),
    ).rejects.toThrow('Сервер не подтвердил изменение пометки')
})
