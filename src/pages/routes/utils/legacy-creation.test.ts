import {expect, test} from 'vitest'

import type {RegisteredAnalyzer} from '@/features/active-analyzer'

import type {RouteModel} from '../model/creation'
import {deriveLegacyCreationContext} from './legacy-creation'

const analyzer: RegisteredAnalyzer = {
    id: '38',
    name: 'СТД-500 787',
    model: 'СТД-500',
    modelId: 21,
    deviceType: 'STD500',
    family: 'STD500',
    deviceKey: null,
    transport: null,
}
const models: RouteModel[] = [
    {id: 20, name: 'STD-500 другой', family: 'STD500'},
    {id: 21, name: 'СТД-500', family: 'STD500'},
    {id: 22, name: 'СТД-510', family: 'STD510'},
    {id: 23, name: 'Falcon', family: 'FALCON'},
    {id: 24, name: 'STD3300', family: 'STD3300'},
]
const input = () => ({
    uid: 12,
    aggregate: {uid: 12, name: '123 -Насос', fulcrumNumbers: [4, 9]},
    analyzer,
    models,
    types: [
        {id: 77, name: 'СКЗ'},
        {id: 18, name: 'Специальный'},
        {id: 17, name: 'Основной'},
    ],
})

test('берёт точную модель выбранного прибора и создаёт три направления каждой реальной опоры', () => {
    const result = deriveLegacyCreationContext(input())
    expect(result.reason).toBe('')
    expect(result.code).toBeNull()
    expect(result.context).toEqual({
        uid: 12,
        analyzerId: '38',
        modelId: 21,
        family: 'STD500',
        routeTypeId: 17,
        template: 'standard',
        name: '123 -Насос',
        fulcrumNumbers: [4, 9],
        groups: [
            {fulcrumNo: 4, direction: 'Horz'},
            {fulcrumNo: 4, direction: 'Vert'},
            {fulcrumNo: 4, direction: 'Axial'},
            {fulcrumNo: 9, direction: 'Horz'},
            {fulcrumNo: 9, direction: 'Vert'},
            {fulcrumNo: 9, direction: 'Axial'},
        ],
    })
})

test('использует выбранный вид, а не первый вид каталога', () => {
    expect(deriveLegacyCreationContext({...input(), typeId: 77}).context).toMatchObject({
        routeTypeId: 77,
        template: 'rms',
    })
})

test('без выбранного анализатора не выводит модель из каталога', () => {
    const result = deriveLegacyCreationContext({...input(), analyzer: null})
    expect(result.context).toBeNull()
    expect(result.reason).toMatch(/выберите анализатор/i)
})

test.each([undefined, 999])(
    'не подменяет отсутствующий modelId=%s первой моделью семейства',
    (modelId) => {
        const result = deriveLegacyCreationContext({...input(), analyzer: {...analyzer, modelId}})
        expect(result.context).toBeNull()
        expect(result.reason).toMatch(/модел/i)
    },
)

test.each([{model: 'Falcon'}, {deviceType: 'STD3300'}, {family: 'STD510'}, {modelId: 23}])(
    'отклоняет противоречивые сведения о приборе %o',
    (change) => {
        const result = deriveLegacyCreationContext({...input(), analyzer: {...analyzer, ...change}})
        expect(result.context).toBeNull()
        expect(result.reason).toMatch(/не соответствует|противореч/i)
    },
)

test('неизвестное семейство не становится СТД-500', () => {
    const result = deriveLegacyCreationContext({
        ...input(),
        analyzer: {...analyzer, model: 'VK', deviceType: 'VK', family: null},
    })
    expect(result.context).toBeNull()
    expect(result.reason).toMatch(/не поддерживается|не распознано/i)
})

test.each([
    {typeId: 999},
    {types: [{id: 77, name: 'СКЗ'}]},
    {
        types: [
            {id: 17, name: 'Основной'},
            {id: 44, name: 'Основной'},
        ],
    },
])('не угадывает отсутствующий или неоднозначный вид %o', (change) => {
    const result = deriveLegacyCreationContext({...input(), ...change})
    expect(result.context).toBeNull()
    expect(result.reason).toMatch(/вид|Основной/i)
})

test('исключает фиктивные опоры, сохраняя номер1000', () => {
    const source = input()
    const result = deriveLegacyCreationContext({
        ...source,
        aggregate: {...source.aggregate, fulcrumNumbers: [1001, 1000, 4]},
    })
    expect(result.context?.fulcrumNumbers).toEqual([4, 1000])
    expect(result.context?.groups).toHaveLength(6)
})

test.each([[4, 4], [0], [1.5]].map((numbers) => ({numbers})))(
    'не создаёт стандарт при непригодном составе %o',
    ({numbers}) => {
        const source = input()
        const result = deriveLegacyCreationContext({
            ...source,
            aggregate: {...source.aggregate, fulcrumNumbers: numbers},
        })
        expect(result.context).toBeNull()
        expect(result.reason).toMatch(/опор/i)
    },
)

test.each([[], [1001]].map((numbers) => ({numbers})))(
    'нулевой реальный состав %o сохраняет проверенный контекст для ручного начала',
    ({numbers}) => {
        const source = input()
        const result = deriveLegacyCreationContext({
            ...source,
            aggregate: {...source.aggregate, fulcrumNumbers: numbers},
        })
        expect(result.context).toEqual({
            uid: 12,
            analyzerId: '38',
            modelId: 21,
            family: 'STD500',
            routeTypeId: 17,
            template: 'standard',
            name: '123 -Насос',
            fulcrumNumbers: [],
            groups: [],
        })
        expect(result.code).toBe('no-fulcrums')
        expect(result.reason).toMatch(/нет реальных опор для стандартного маршрута/i)
    },
)

test.each([
    ['STD510', 22, 22],
    ['FALCON', 23, 16],
] as const)(
    'контекст %s разрешает генерацию по конфигурации агрегата',
    (family, modelId, deviceTypeCode) => {
        const result = deriveLegacyCreationContext({
            ...input(),
            analyzer: {
                ...analyzer,
                model: family,
                deviceType: family,
                family,
                modelId,
                deviceTypeCode,
            },
        })
        expect(result.context).toMatchObject({family, deviceTypeCode, name: '123 -Насос'})
        expect(result.context).not.toHaveProperty('modelId')
        expect(result.reason).toBe('')
        expect(result.context).not.toHaveProperty('config')
    },
)

test('контекст не меняет исходные массивы', () => {
    const source = input()
    const original = structuredClone(source)
    deriveLegacyCreationContext(source)
    expect(source).toEqual(original)
})

test('СТД-3300 использует подтверждённый контекст для начального задания всех видов', () => {
    for (const typeId of [17, 18, 77]) {
        const result = deriveLegacyCreationContext({
            ...input(),
            typeId,
            analyzer: {
                ...analyzer,
                model: 'STD3300',
                deviceType: 'STD3300',
                family: 'STD3300',
                modelId: 24,
            },
        })
        expect(result.reason).toBe('')
        expect(result.context?.family).toBe('STD3300')
    }
})

test.each([
    ['STD510', 22],
    ['FALCON', 16],
] as const)(
    'каталог типа %s достаточен для ручного создания без runtime-модели',
    (family, deviceTypeCode) => {
        for (const routeTypeId of [17, 18, 77]) {
            const result = deriveLegacyCreationContext({
                ...input(),
                typeId: routeTypeId,
                models: [],
                analyzer: {
                    ...analyzer,
                    id: `type:${deviceTypeCode}`,
                    model: family,
                    modelId: undefined,
                    family,
                    deviceType: family,
                    deviceTypeCode,
                },
            })
            expect(result.context).toMatchObject({family, routeTypeId, deviceTypeCode})
            expect(result.context?.modelId).toBeUndefined()
            expect(result.code).toBeNull()
        }
    },
)
