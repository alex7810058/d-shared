import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, ApiResponseError} from '@/shared/api'

import {
    CreatedAggregateUnconfirmedError,
    createFromStandard,
    StaleStandardError,
} from '../api/create-from-standard'
import {selected, standardFixture, standardTransport} from './fixtures/standard-transport'

const input = {name: 'Тест', unitid: 'TEST', placement_id: 1}
const {configuration} = standardFixture
afterEach(() => vi.restoreAllMocks())

test('передаёт только ключ, ревизию и реквизиты машины, без промежуточных записей', async () => {
    const {request} = standardTransport()
    await expect(createFromStandard(input, selected)).resolves.toEqual({id: 42})
    expect(request.mock.calls.map(([args]) => [args.iface, args.method])).toEqual([
        [apiIfaces.unit, apiMethods.getEtalon],
        [apiIfaces.unit, apiMethods.createUnitFromEtalon],
        [apiIfaces.unit, apiMethods.getOne],
        [apiIfaces.unit, apiMethods.getProperties],
        [apiIfaces.unitPicture, apiMethods.getList],
    ])
    expect(request.mock.calls[1]![0].data).toEqual({
        etalonId: 5,
        expectedRevision: 7,
        placementId: 1,
        unitid: 'TEST',
        name: 'Тест',
    })
})

test('не подменяет выбранную ревизию при изменении эталона до создания', async () => {
    const {request} = standardTransport()
    await expect(createFromStandard(input, {...selected, revision: 6})).rejects.toBeInstanceOf(
        StaleStandardError,
    )
    expect(request).toHaveBeenCalledOnce()
})

test('если эталон архивировали после выбора, сообщает об устаревшем выборе до создания машины', async () => {
    const {request} = standardTransport()
    request.mockRejectedValueOnce(new ApiResponseError('ETALON_NOT_FOUND: 5'))
    await expect(createFromStandard(input, selected)).rejects.toBeInstanceOf(StaleStandardError)
    expect(request).toHaveBeenCalledOnce()
})

test.each([
    ['Unknown method', /недоступно/],
    ['AGGREGATE_COPY_ROUTE_FAILED', /функции маршрутов. Агрегат не создан/],
] as const)('при отказе %s не повторяет создание через старый каталог', async (code, message) => {
    const {request} = standardTransport()
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) => {
        if (args.method === apiMethods.createUnitFromEtalon) throw new ApiResponseError(code)
        return transport(args, parse)
    })
    await expect(createFromStandard(input, selected)).rejects.toThrow(message)
    expect(request.mock.calls.map(([args]) => args.method)).toEqual([
        apiMethods.getEtalon,
        apiMethods.createUnitFromEtalon,
    ])
})

function createWithBearingReadback(fulcrum: string) {
    const model = {id: 'p', catalogItemId: 7, cid: 'C', ciid: 'M', kind: 'slide'}
    const {request, state} = standardTransport({
        configuration: {...configuration, bearings: [{...model, fulcrumId: 'f1'}]},
    })
    const transport = request.getMockImplementation()!
    request.mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.getOne)
            return parse({...state.unit, bearings: [{...model, fulcrum, fulcrumId: 'f1'}]})
        return transport(args, parse)
    })
    return createFromStandard(input, selected)
}

test('подтверждает перенос модели при совпадении обеих ссылок на опору', async () => {
    await expect(createWithBearingReadback('f1')).resolves.toEqual({id: 42})
})

test('не подтверждает перенос модели при расхождении ссылок на опору', async () => {
    await expect(createWithBearingReadback('f2')).rejects.toMatchObject({aggregateId: 42})
})

test.each([
    {configuration: {...configuration, bearings: [{id: 'p', fulcrumId: 'f1', fulcrum: 'f2'}]}},
    {configuration: {...configuration, shafts: {}}},
    {defects: [{id: 'd', fulcrums: ['f1'], fulcrum_ids: ['f2']}]},
    {properties: {...standardFixture.properties, monitoring: 1}},
    {properties: {...standardFixture.properties, maxInspectIntervalDays: -1}},
    {images: {...standardFixture.images, functional: 1}},
    {images: {...standardFixture.images, cinematic: null}},
])('не создаёт машину при повреждённой конфигурации R13, случай %#', async (patch) => {
    const {request} = standardTransport(patch)
    await expect(createFromStandard(input, selected)).rejects.toThrow(/./)
    expect(request).toHaveBeenCalledOnce()
})

function setupCopyName(source: string, receipt: string, saved = receipt) {
    const {state, request} = standardTransport({
        properties: {
            ...standardFixture.properties,
            name: source,
            isVertical: source.includes('(В)'),
        },
    })
    const transport = request.getMockImplementation()!
    request.mockImplementation((args, parse) =>
        transport(args, (value) => {
            if (args.method !== apiMethods.createUnitFromEtalon) return parse(value)
            state.unit!.name = saved
            return parse({...(value as object), name: receipt})
        }),
    )
}

test.each([
    ['Насос', 'Насос'],
    ['Насос_1', 'Насос_1_12'],
    ['Насос(В)', 'Насос(В)_1'],
    ['Н'.repeat(297) + '🚀А', 'Н'.repeat(297) + '_1'],
    ['Н'.repeat(294) + '🚀А(В)', 'Н'.repeat(294) + '(В)_1'],
])('подтверждает автоматическое название из эталона, случай %#', async (source, receipt) => {
    setupCopyName(source, receipt)
    await expect(createFromStandard({placement_id: 1}, selected)).resolves.toEqual({id: 42})
})

test.each(['Насос_0', 'Насос_01', 'Насос_1_2', 'Другой_1', 'Насос_1а'])(
    'отвергает недопустимое автоматическое название «%s», даже если оно записано',
    async (receipt) => {
        setupCopyName('Насос', receipt)
        await expect(createFromStandard({placement_id: 1}, selected)).rejects.toThrow(
            CreatedAggregateUnconfirmedError,
        )
    },
)

test('сохраняет точное ручное имя даже при автоматическом подборе кода', async () => {
    setupCopyName('Насос', 'Тест_1')
    await expect(createFromStandard({name: 'Тест', placement_id: 1}, selected)).rejects.toThrow(
        CreatedAggregateUnconfirmedError,
    )
})

test('не подтверждает создание, если при чтении найден другой суффикс', async () => {
    setupCopyName('Насос', 'Насос_1', 'Насос_2')
    await expect(createFromStandard({placement_id: 1}, selected)).rejects.toMatchObject({
        aggregateId: 42,
    })
})
