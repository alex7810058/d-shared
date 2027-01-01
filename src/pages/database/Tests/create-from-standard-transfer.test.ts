import {afterEach, expect, test, vi} from 'vitest'

import {schemeImagesApi} from '@/entities/aggregate'
import {apiIfaces, apiMethods, getUnitList} from '@/shared/api'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {createFromStandard, CreatedAggregateUnconfirmedError} from '../api/create-from-standard'
import {selected as key, standardFixture, standardTransport} from './fixtures/standard-transport'

afterEach(() => vi.restoreAllMocks())
const input = {name: 'Тест', unitid: 'TEST', placement_id: 14}

test('подтверждает переход от прежних полей эталона к числовым параметрам созданной машины', async () => {
    const block = standardFixture.configuration.blocks[0]!
    const {request} = standardTransport({
        configuration: {
            ...standardFixture.configuration,
            blocks: [
                {
                    ...block,
                    number: 1,
                    type: {value: 'pump', label: 'Насос'},
                    maintenancePeriod: '9000',
                    lowerBound: '23.5',
                    upperBound: '26',
                },
            ],
        },
    })
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) =>
        transport(args, (value) => {
            if (args.iface === apiIfaces.unit && args.method === apiMethods.getOne)
                return parse({
                    ...(value as object),
                    blocks: [
                        {
                            ...block,
                            blockNumber: 1,
                            type: 6,
                            btwRepair: 9000,
                            foMin: 23.5,
                            foMax: 26,
                        },
                    ],
                })
            return parse(value)
        }),
    )
    await expect(createFromStandard(input, key)).resolves.toEqual({id: 42})
})

test('создаёт пустой агрегат из минимального эталона с настройками по умолчанию', async () => {
    const {state} = standardTransport({
        properties: {
            ...standardFixture.properties,
            monitoring: false,
            reportId: -1,
            maxInspectIntervalDays: 100,
        },
        configuration: {
            blocks: [],
            shafts: [],
            fulcrums: [],
            bearings: [],
            transmissions: [],
            supplements: [],
        },
        defects: [],
        images: {functional: '', cinematic: ''},
    })
    await expect(createFromStandard(input, key)).resolves.toEqual({id: 42})
    expect(state.unit).toMatchObject({
        blocks: [],
        fulcrums: [],
        bearings: [],
        supplements: [],
        possible_defects: [],
    })
    expect(state.properties).toMatchObject({maxInspectIntervalDays: 100, monitoring: false})
})

test('переносит текст схемы и координаты опор вместе с рисунками', async () => {
    const texts = [
        {id: 'text1', text: 'Двигатель', placement: {functional: '(10%, 10%)(20%, 20%)'}},
    ]
    const placements = {f1: {number: '1', placement: {functional: '(0%, 0%)(10%, 10%)'}}}
    const {state} = standardTransport({
        markup: {id: '__fp__', _texts: texts, _fulcrum_placements: placements},
    })
    await expect(createFromStandard(input, key)).resolves.toEqual({id: 42})
    expect(state.unit?.shafts).toContainEqual(
        expect.objectContaining({
            id: '__fp__',
            _texts: texts,
            _fulcrum_placements: placements,
        }),
    )
    expect(state.properties.maxInspectIntervalDays).toBe(101)
})

test.each([true, false])(
    'проверяет направление, два экземпляра и рисунки при наличии служебных полей — %s',
    async (marked) => {
        const defects = ['a', 'b'].map((id) => ({
            id,
            block: 'b1',
            fulcrumIds: ['f2', 'f1'],
            diag_state_id: 624,
            is_active: id === 'a',
            ...(marked
                ? {
                      nativeWorkingDsId: id,
                      processorSourceId: 29,
                      processorSourceSha256: 'B'.repeat(64),
                  }
                : {}),
        }))
        const {state} = standardTransport({
            defects,
            properties: {...standardFixture.properties, isVertical: true},
        })
        await expect(createFromStandard(input, key)).resolves.toEqual({id: 42})
        const loaded = aggregateDraftApi.parse(await getUnitList(), 42)
        expect(loaded.name).toBe('Тест(В)')
        expect(loaded.possible_defects).toEqual(defects)
        expect(loaded.fulcrums).toEqual(standardFixture.configuration.fulcrums)
        expect(state.properties).toMatchObject({
            templateName: 'Связь',
            maxInspectIntervalDays: 101,
            monitoring: true,
            reportId: 5,
        })
        expect(await schemeImagesApi.load(42)).toEqual(standardFixture.images)
    },
)

const versionChange = {
    id: 'a',
    processorSourceId: 29,
    fromSha256: 'A'.repeat(64),
    toSha256: 'B'.repeat(64),
}

function createWithVersionChange(
    assignmentVersionChanges: (typeof versionChange)[] | undefined,
    patch: Record<string, unknown> = {},
) {
    const defects = ['a', 'b'].map((id) => ({
        id,
        block: 'b1',
        fulcrumIds: ['f2', 'f1'],
        diag_state_id: 624,
        is_active: id === 'a',
        nativeWorkingDsId: id,
        processorSourceId: 29,
        processorSourceSha256: id === 'a' ? versionChange.fromSha256 : versionChange.toSha256,
    }))
    const {request} = standardTransport({defects})
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) =>
        transport(args, (value) => {
            if (args.method === apiMethods.createUnitFromEtalon && assignmentVersionChanges)
                return parse({...(value as object), assignmentVersionChanges})
            if (args.iface === apiIfaces.unit && args.method === apiMethods.getOne)
                return parse({
                    ...(value as object),
                    possible_defects: [
                        {...defects[0], processorSourceSha256: versionChange.toSha256, ...patch},
                        defects[1],
                    ],
                })
            return parse(value)
        }),
    )
    return createFromStandard(input, key)
}

test('подтверждает смену версии справочника только у указанного экземпляра правила', async () => {
    await expect(createWithVersionChange([versionChange])).resolves.toEqual({id: 42})
})

test.each([
    ['нет подтверждения', undefined],
    ['пустой список', []],
    ['дубликат', [versionChange, versionChange]],
    ['неизвестное назначение', [versionChange, {...versionChange, id: 'missing'}]],
    ['некорректная версия', [{...versionChange, toSha256: 'bad'}]],
    ['лишнее подтверждение', [versionChange, {...versionChange, id: 'b'}]],
    ['другое назначение', [{...versionChange, id: 'b'}]],
    ['другое правило', [{...versionChange, processorSourceId: 30}]],
    ['другая исходная версия', [{...versionChange, fromSha256: 'C'.repeat(64)}]],
    ['другая итоговая версия', [{...versionChange, toSha256: 'C'.repeat(64)}]],
])('не подтверждает смену версии справочника, если %s', async (_, changes) => {
    await expect(createWithVersionChange(changes)).rejects.toMatchObject({aggregateId: 42})
})

test.each([
    {nativeWorkingDsId: 'b'},
    {processorSourceId: 30},
    {number: '2'},
    {fulcrumIds: ['f1', 'f2']},
    {is_active: false},
    {processorSourceSha256: versionChange.fromSha256},
])('при подтверждённой смене версии отклоняет расхождение в назначении %j', async (patch) => {
    await expect(createWithVersionChange([versionChange], patch)).rejects.toMatchObject({
        aggregateId: 42,
    })
})

test.each(['_texts', '_fulcrum_placements'])(
    'не подтверждает создание при потере %s служебного маркера',
    async (field) => {
        const {request, state} = standardTransport({
            markup: {
                id: '__fp__',
                _texts: [{id: 't', text: 'Текст'}],
                _fulcrum_placements: {f1: {number: '1'}},
            },
        })
        const transport = request.getMockImplementation()!
        request.mockImplementation((args, parse) =>
            transport(args, (value) => {
                if (
                    args.iface === apiIfaces.unit &&
                    args.method === apiMethods.getOne &&
                    state.unit
                ) {
                    const unit = structuredClone(state.unit)
                    const marker = (unit.shafts as Record<string, unknown>[]).find(
                        (row) => row.id === '__fp__',
                    )!
                    delete marker[field]
                    return parse(unit)
                }
                return parse(value)
            }),
        )
        await expect(createFromStandard(input, key)).rejects.toMatchObject({aggregateId: 42})
    },
)

test.each([
    'properties',
    'monitoring',
    'pictures',
    'defects',
    'identity',
    'source',
    'master',
    'report',
    'revision',
])('сохраняет ID созданного агрегата при неподтверждённом переносе: %s', async (failure) => {
    const {state, request} = standardTransport()
    const transport = request.getMockImplementation()!
    request.mockImplementation(async (args, parse) => {
        const result = await transport(args, parse)
        if (args.method === apiMethods.getProperties) {
            if (failure === 'source')
                return parse({...(result as object), sourceEtalon: {...key, etalonId: 42}})
            if (failure === 'revision')
                return parse({...(result as object), sourceEtalon: {...key, revision: 8}})
            if (failure === 'master')
                return parse({
                    ...(result as object),
                    properties: {...state.properties, masterShaftNo: 2},
                })
            if (failure === 'report')
                return parse({
                    ...(result as object),
                    properties: {...state.properties, reportId: -1},
                })
        }
        if (failure === 'properties' && args.method === apiMethods.getProperties)
            return parse({...(result as object), rawMaxInspectIntervalDays: 100})
        if (failure === 'monitoring' && args.method === apiMethods.getProperties)
            return parse({
                ...(result as object),
                properties: {...state.properties, monitoring: false},
            })
        if (
            failure === 'pictures' &&
            args.iface === apiIfaces.unitPicture &&
            args.method === apiMethods.getList &&
            state.pictures.length
        )
            return parse([])
        if (args.iface === apiIfaces.unit && args.method === apiMethods.getOne && state.unit) {
            if (failure === 'defects') return parse({...state.unit, possible_defects: []})
            if (failure === 'identity') return parse({...state.unit, name: 'Другой агрегат'})
        }
        return result
    })
    await expect(createFromStandard(input, key)).rejects.toMatchObject({
        constructor: CreatedAggregateUnconfirmedError,
        aggregateId: 42,
    })
    expect(
        request.mock.calls.filter(
            ([args]) =>
                args.iface === apiIfaces.unit && args.method === apiMethods.createUnitFromEtalon,
        ),
    ).toHaveLength(1)
})

test.each([apiMethods.getOne, apiMethods.getProperties, apiMethods.getList])(
    'сообщает ID при сбое проверки после создания, метод %s',
    async (failure) => {
        const {request} = standardTransport()
        const transport = request.getMockImplementation()!
        request.mockImplementation((args, parse) => {
            if (args.method === failure) throw Error('Сбой связи')
            return transport(args, parse)
        })
        await expect(createFromStandard(input, key)).rejects.toMatchObject({aggregateId: 42})
    },
)

test('при потере ответа создания требует проверить идентификатор перед повтором', async () => {
    const {request} = standardTransport()
    const transport = request.getMockImplementation()!
    request.mockImplementation(async (args, parse) => {
        const result = await transport(args, parse)
        if (args.iface === apiIfaces.unit && args.method === apiMethods.createUnitFromEtalon)
            throw Error('Таймаут после записи')
        return result
    })
    await expect(createFromStandard(input, key)).rejects.toThrow(/перед повтором.*«TEST»/)
    expect(
        request.mock.calls.filter(
            ([args]) =>
                args.iface === apiIfaces.unit && args.method === apiMethods.createUnitFromEtalon,
        ),
    ).toHaveLength(1)
})
