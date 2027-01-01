import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {unitWithNumbers} from '../../Tests/fulcrum-fixture'
import {getCreationAggregate} from '../creation-source-repository'

afterEach(() => vi.restoreAllMocks())

const unit = () => ({...unitWithNumbers(12, [4, 9]), unitid: '123', name: 'Насос'})

test('одним чтением получает имя и реальные опоры агрегата, включая опору без вала', async () => {
    const row = unit()
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) =>
            parse([
                {...row, fulcrums: [...row.fulcrums, {id: 'direct', block: 'block', number: 15}]},
            ]),
        )
    expect(await getCreationAggregate(12)).toEqual({
        uid: 12,
        name: '123 -Насос',
        fulcrumNumbers: [4, 9, 15],
    })
    expect(request).toHaveBeenCalledExactlyOnceWith(
        {iface: apiIfaces.unit, method: apiMethods.getList, where: 'id = 12'},
        expect.any(Function),
    )
})

test('не включает фиктивные номера в состав стандартного маршрута', async () => {
    const row = unit()
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse([{...row, ...unitWithNumbers(12, [1001, 1000, 4])}]),
    )
    expect((await getCreationAggregate(12)).fulcrumNumbers).toEqual([4, 1000])
})

test.each([
    {label: 'массив опор', configuration: {fulcrums: []}},
    {
        label: 'JSON-массивы',
        configuration: {
            blocks: JSON.stringify(unit().blocks),
            shafts: JSON.stringify(unit().shafts),
            fulcrums: '[]',
        },
    },
    {label: 'пустая конфигурация', configuration: {blocks: [], shafts: [], fulcrums: []}},
])('явно пустые опоры: $label сохраняют источник для ручного начала', async ({configuration}) => {
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) => parse([{...unit(), ...configuration}]))
    expect(await getCreationAggregate(12)).toEqual({
        uid: 12,
        name: '123 -Насос',
        fulcrumNumbers: [],
    })
    expect(request).toHaveBeenCalledTimes(1)
})

test.each([
    {label: 'нет опор', configuration: {fulcrums: undefined}},
    {label: 'null опоры', configuration: {fulcrums: null}},
    {label: 'сломанный JSON опор', configuration: {fulcrums: '['}},
    {label: 'нет блоков', configuration: {blocks: undefined, fulcrums: []}},
    {label: 'нет валов', configuration: {shafts: undefined, fulcrums: []}},
    {label: 'null блоки', configuration: {blocks: null, fulcrums: []}},
    {label: 'не массив валов', configuration: {shafts: {}, fulcrums: []}},
    {
        label: 'отсутствующий блок вала',
        configuration: {shafts: [{id: 'shaft', block: 'missing'}], fulcrums: []},
    },
    {label: 'вал без блока', configuration: {shafts: [{id: 'shaft'}], fulcrums: []}},
    {
        label: 'повтор ID блока',
        configuration: {blocks: [...unit().blocks, ...unit().blocks], fulcrums: []},
    },
    {
        label: 'неверная нумерация блока',
        configuration: {blocks: [{id: 'block', first_fulcrum: -1}], fulcrums: []},
    },
    {
        label: 'карта отсутствующей опоры',
        configuration: {
            shafts: [{id: '__fp__', _fulcrum_placements: {missing: {number: 1}}}],
            fulcrums: [],
        },
    },
])('не считает ошибку конфигурации пустым составом: $label', async ({configuration}) => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) =>
        parse([{...unit(), ...configuration}]),
    )
    await expect(getCreationAggregate(12)).rejects.toThrow(/опор|конфигурац|блок|вал/i)
})

test.each(
    [
        [],
        [{...unit(), id: 13}],
        [unit(), unit()],
        [{...unit(), name: ''}],
        [{...unit(), unitid: ''}],
        [{...unit(), fulcrums: [{id: 'orphan', shaft: 'missing', number: 3}]}],
        [
            {
                ...unit(),
                fulcrums: [
                    {id: 'a', block: 'block', number: 4},
                    {id: 'b', block: 'block', number: 4},
                ],
            },
        ],
    ].map((rows) => ({rows})),
)('не выдаёт неполный или чужой агрегат за источник создания %o', async ({rows}) => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) => parse(rows))
    await expect(getCreationAggregate(12)).rejects.toThrow(/агрегат|опор/i)
})

test('ошибка нумерации остаётся понятной, запросов записи нет', async () => {
    const row = unit()
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async (_, parse) =>
            parse([{...row, fulcrums: [{id: 'f', shaft: 'missing', number: 3}]}]),
        )
    await expect(getCreationAggregate(12)).rejects.toThrow('Не найден вал опоры')
    expect(request).toHaveBeenCalledTimes(1)
})
