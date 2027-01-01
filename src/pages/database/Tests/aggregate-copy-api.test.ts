import {afterEach, expect, test, vi} from 'vitest'

import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'

import {copyAggregate, loadAggregateCopySource} from '../api/aggregate-copy-api'

const source = {
    id: 12,
    name: 'Насос',
    unitid: 'P12',
    placement_id: 1,
    deleted_at: null,
    created_at: 'old',
    total_op_time: {hours: 500},
}
const configuration = {
    description: 'Описание',
    template: null,
    tcatalog: null,
    allow_multiple_input_shafts: false,
    blocks: [{id: 'b1', name: 'Блок'}],
    shafts: [
        {id: 's1', block: 'b1'},
        {id: '__fp__', texts: [{id: 'text', text: 'Пометка'}]},
    ],
    fulcrums: [{id: 'f1', shaft: 's1', placements: {functional: {x: 3, y: 8}}}],
    bearings: [],
    transmissions: [],
    supplements: [],
    possible_defects: [{id: 'd1', fulcrum: 'f1'}],
}
const version = {sourceId: 12, snapshotSha256: 'a'.repeat(64), graphSha256: 'b'.repeat(64)}
const input = {name: 'Копия', unitid: 'P13', placement_id: 2}
afterEach(() => vi.restoreAllMocks())

function blockCopy(foMin: number) {
    const original = {
        ...configuration,
        blocks: [
            {
                id: 'b1',
                number: 1,
                type: 'motor-async',
                maintenancePeriod: '9000',
                lowerBound: '23.0',
                upperBound: '26',
            },
        ],
    }
    api({
        snapshot: {configuration: original},
        savedBlocks: [{id: 'b1', blockNumber: 1, type: 1, btwRepair: 9000, foMin, foMax: 26}],
    })
    return copyAggregate(12, input)
}
test('признаёт копию при смене формата полей блока', async () => {
    await expect(blockCopy(23)).resolves.toEqual({id: 13})
})
test('отличает фактическую смену границы частоты от смены формата', async () => {
    await expect(blockCopy(24)).rejects.toMatchObject({aggregateId: 13})
})

function api(
    options: {
        imageError?: boolean
        imageMismatch?: boolean
        mismatch?: boolean
        collision?: boolean
        bearings?: unknown[]
        savedBearings?: unknown[]
        savedDefects?: unknown[]
        savedShafts?: unknown[]
        savedBlocks?: unknown[]
        refusal?: string
        sourceError?: string
        snapshot?: Record<string, unknown>
        resultId?: number
    } = {},
) {
    const {id, name} = source
    const rows: unknown[] = [
        structuredClone(source),
        ...(options.collision ? [{...source, id: 20, unitid: 'P13'}] : []),
    ]
    const snapshot = {
        ...version,
        name,
        configuration: {...configuration, bearings: options.bearings ?? []},
        ...options.snapshot,
    }
    const pictures = [
        {uid: 12, kind: 'functional', contents: 'data:image/png;base64,AQID', deleted_at: null},
    ]
    return vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === apiIfaces.unit && args.method === apiMethods.getAggregateCopySource) {
            if (options.sourceError) throw new ApiResponseError(options.sourceError)
            if ((args.data as {id: number}).id !== id)
                throw new ApiResponseError('AGGREGATE_COPY_SOURCE_NOT_FOUND')
            return parse(snapshot)
        }
        if (args.iface === apiIfaces.unit && args.method === apiMethods.getList) return parse(rows)
        if (args.iface === apiIfaces.unitPicture && args.method === apiMethods.getList)
            return parse(pictures.filter((p) => args.where === `uid = ${p.uid}`))
        if (args.iface === apiIfaces.unitPicture && args.method === apiMethods.create) {
            if (options.imageError) throw Error('offline')
            const value = args.data as (typeof pictures)[number]
            pictures.push(options.imageMismatch ? {...value, contents: 'другое'} : value)
            return parse(value)
        }
        if (args.iface === apiIfaces.unit && args.method === apiMethods.copyAggregate) {
            if (options.refusal) throw new ApiResponseError(options.refusal)
            if (options.snapshot?.pictures)
                for (const [kind, contents] of Object.entries(options.snapshot.pictures))
                    pictures.push({uid: 13, kind, contents: String(contents), deleted_at: null})
            rows.push({
                id: 13,
                deleted_at: null,
                ...input,
                ...snapshot.configuration,
                bearings: JSON.stringify(options.savedBearings ?? snapshot.configuration.bearings),
                ...(options.savedBlocks ? {blocks: JSON.stringify(options.savedBlocks)} : {}),
                ...(options.savedShafts ? {shafts: JSON.stringify(options.savedShafts)} : {}),
                ...(options.savedDefects ? {possible_defects: options.savedDefects} : {}),
                ...(options.mismatch ? {blocks: []} : {}),
            })
            return parse({id: options.resultId ?? 13})
        }
        throw Error(`Неожиданный запрос ${args.iface}.${args.method}`)
    })
}

test('копирует конфигурацию со связями, пометками и изображением; исключает служебные поля', async () => {
    const request = api()
    expect(await copyAggregate(12, input)).toEqual({id: 13})
    expect(request.mock.calls.filter(([a]) => a.iface === apiIfaces.unit).map(([a]) => a)).toEqual([
        {iface: apiIfaces.unit, method: apiMethods.getAggregateCopySource, data: {id: 12}},
        expect.objectContaining({method: apiMethods.getList}),
        {iface: apiIfaces.unit, method: apiMethods.copyAggregate, data: {...input, ...version}},
        expect.objectContaining({method: apiMethods.getList}),
    ])
    expect(
        request.mock.calls.some(
            ([a]) => a.iface === apiIfaces.unitPicture && a.method === apiMethods.create,
        ),
    ).toBe(true)
})

test('передаёт null при отсутствии графа, не отправляет подменённую конфигурацию', async () => {
    const request = api({snapshot: {graphSha256: null}})
    const snapshot = await loadAggregateCopySource(12)
    snapshot.configuration.possible_defects = []
    await expect(copyAggregate(snapshot, input)).rejects.toThrow(/13.*создан/)
    expect(
        request.mock.calls.find(([a]) => a.method === apiMethods.copyAggregate)?.[0].data,
    ).toEqual({...input, ...version, graphSha256: null})
})

test.each([
    {sourceId: 13},
    {graphSha256: undefined},
    {snapshotSha256: 'z'.repeat(64)},
    {graphSha256: ''},
    {configuration: {blocks: []}},
])('отклоняет неполный или чужой снимок %j', async (snapshot) => {
    const request = api({snapshot})
    await expect(copyAggregate(12, input)).rejects.toThrow(/снимок/)
    expect(request).toHaveBeenCalledTimes(1)
})

test.each([
    {sourceError: 'this.apis.baseCRUD[method] is not a function'},
    {refusal: 'Method not found'},
])('на старом сервере останавливается без unit.create %j', async (options) => {
    const request = api(options)
    await expect(copyAggregate(12, input)).rejects.toThrow(/не поддерживает/)
    expect(request.mock.calls.some(([a]) => a.method === apiMethods.create)).toBe(false)
})

test.each([{sourceError: 'ASSIGNMENT_DIVERGED: d1'}, {refusal: 'ASSIGNMENT_DIVERGED: d1'}])(
    'объясняет расхождение при чтении или вставке %j',
    async (options) => {
        const request = api(options)
        await expect(copyAggregate(12, input)).rejects.toThrow(/расходится/)
        expect(request.mock.calls.some(([a]) => a.method === apiMethods.create)).toBe(false)
    },
)

test('не пишет изображения по идентификатору исходника', async () => {
    const request = api({resultId: 12})
    await expect(copyAggregate(12, input)).rejects.toThrow(
        /Не удалось подтвердить создание агрегата.*«P13»/,
    )
    expect(request.mock.calls.some(([a]) => a.method === apiMethods.create)).toBe(false)
})

test.each([{imageError: true}, {imageMismatch: true}, {mismatch: true}])(
    'сообщает ID созданной записи при неподтверждённом переносе %j',
    async (options) => {
        const request = api(options)
        await expect(copyAggregate(12, input)).rejects.toThrow(/13.*создан/)
        expect(
            request.mock.calls.filter(
                ([args]) =>
                    args.iface === apiIfaces.unit && args.method === apiMethods.copyAggregate,
            ),
        ).toHaveLength(1)
    },
)

test.each([
    ['AGGREGATE_COPY_ROUTE_AMBIGUOUS', /несколько маршрутов/],
    ['AGGREGATE_COPY_MULTIPLE_MAIN_ROUTES', /один основной/],
    ['AGGREGATE_COPY_ROUTE_TYPE_UNVERIFIED', /определить вид маршрута/],
    ['AGGREGATE_COPY_ROUTE_FAILED', /функции маршрутов. Агрегат не создан/],
    ['BLOCK_FIELD_CONFLICT: b1.blockNumber/number', /разные значения.*блока/],
    ['AGGREGATE_COPY_VERSION_INVALID', /Скопируйте агрегат заново/],
    ['AGGREGATE_COPY_NAME_DUPLICATE', /название уже используется/],
    ['AGGREGATE_UNITID_DUPLICATE', /идентификатор агрегата уже используется/],
    ['AGGREGATE_COPY_PLACEMENT_NOT_FOUND', /размещение не найдено/],
    ['ASSIGNMENT_READBACK_MISMATCH', /Сервер отменил изменения/],
] as const)('показывает явный отказ без повтора записи %s', async (refusal, message) => {
    const request = api({refusal})
    await expect(copyAggregate(12, input)).rejects.toThrow(message)
    expect(request.mock.calls.filter(([a]) => a.method === apiMethods.copyAggregate)).toHaveLength(
        1,
    )
})

test('дубликат идентификатора не создаёт новую запись', async () => {
    const request = api({collision: true})
    await expect(copyAggregate(12, input)).rejects.toThrow(/идентификатор/)
    expect(
        request.mock.calls.some(
            ([a]) => a.method === apiMethods.copyAggregate || a.method === apiMethods.create,
        ),
    ).toBe(false)
})

test('отсутствующий источник не вызывает запись', async () => {
    const request = api()
    await expect(copyAggregate(99, input)).rejects.toThrow('Исходный агрегат не найден')
    expect(
        request.mock.calls.some(
            ([a]) => a.method === apiMethods.copyAggregate || a.method === apiMethods.create,
        ),
    ).toBe(false)
})

test('проверяет порядок опор при копировании между разными форматами ответа', async () => {
    const card = {id: 'd1', block: 'b1', diag_state_id: 624}
    const order = ['f2', 'f1']
    api({
        snapshot: {
            configuration: {
                ...configuration,
                fulcrums: [...configuration.fulcrums, {id: 'f2', shaft: 's1'}],
                possible_defects: [{...card, fulcrumIds: order}],
            },
        },
        savedDefects: [{...card, fulcrums: order, fulcrum_ids: order}],
    })
    await expect(copyAggregate(12, input)).resolves.toEqual({id: 13})
})

test('при копировании переносит модель и меняет только старую ссылку на опору', async () => {
    const model = {id: 'br', catalogItemId: 7, cid: 'C', ciid: 'M', kind: 'rolling'}
    const marker = {id: '__fp__', fulcrumId: 'marker'}
    const bearings = [{...model, fulcrumId: 'f1'}, marker]
    api({bearings, savedBearings: [{...model, fulcrum: 'f1'}, marker]})
    await expect(copyAggregate(12, input)).resolves.toEqual({id: 13})
})

test('при проверке копии принимает прежнюю и совпадающую ссылки на ту же опору', async () => {
    api({
        bearings: [
            {id: 'a', fulcrum: 'f1'},
            {id: 'b', fulcrum: 'f1'},
        ],
        savedBearings: [
            {id: 'a', fulcrumId: 'f1'},
            {id: 'b', fulcrum: 'f1', fulcrumId: 'f1'},
        ],
    })
    await expect(copyAggregate(12, input)).resolves.toEqual({id: 13})
})

test('разные номера одного блока останавливают копирование до записи', async () => {
    const request = api({
        snapshot: {
            configuration: {
                ...configuration,
                blocks: [{id: 'b1', name: 'Насос', blockNumber: 1, number: 4}],
            },
        },
    })
    await expect(copyAggregate(12, input)).rejects.toThrow(/Насос.+разные значения.+номер блока/)
    expect(request.mock.calls.some(([r]) => r.method === apiMethods.copyAggregate)).toBe(false)
})

test('две разные ссылки останавливают копирование до записи', async () => {
    const request = api({bearings: [{id: 'br', name: '6205', fulcrumId: 'f1', fulcrum: 'f2'}]})
    await expect(copyAggregate(12, input)).rejects.toThrow(/6205.+разные опоры/)
    expect(request.mock.calls.some(([args]) => args.method === apiMethods.copyAggregate)).toBe(
        false,
    )
})

test('отличает отказ сервера по опоре от неизвестного результата копирования', async () => {
    api({
        bearings: [{id: 'br', name: '6205', fulcrum: 'f1'}],
        refusal: 'BEARING_FULCRUM_UNRESOLVED: br',
    })
    await expect(copyAggregate(12, input)).rejects.toThrow(
        'Не удалось определить опору подшипника «6205».',
    )
})

test('при отказе копирования назначения не предлагает отменить правки в редакторе', async () => {
    api({refusal: 'ASSIGNMENT_IDENTITY_CONFLICT: d1'})
    await expect(copyAggregate(12, input)).rejects.toThrow(
        /^Сервер не подтвердил назначение дефекта для копии агрегата\.$/,
    )
})

test('если обе схемы входят в снимок, клиент только перечитывает их после вставки', async () => {
    const pictures = {
        functional: 'data:image/png;base64,AQID',
        cinematic: 'data:image/png;base64,BAUG',
    }
    const request = api({snapshot: {pictures}})
    const snapshot = await loadAggregateCopySource(12)
    expect(snapshot.pictures).toEqual(pictures)
    expect(await copyAggregate(snapshot, input)).toEqual({id: 13})
    expect(
        request.mock.calls.filter(([a]) => a.iface === apiIfaces.unitPicture).map(([a]) => a),
    ).toEqual([
        {
            iface: apiIfaces.unitPicture,
            method: apiMethods.getList,
            data: {compactImages: true},
            where: 'uid = 13',
        },
    ])
})

test('сверяет разметку и валы независимо от новых ID трёх маршрутных позиций', async () => {
    const slots = {_dies_copy_route_slots_v1: [{id: 44, type: 17}, null, null]}
    const shafts = configuration.shafts.map((row) =>
        row.id === '__fp__' ? {...row, ...slots} : row,
    )
    api({savedShafts: shafts})
    await expect(copyAggregate(12, input)).resolves.toEqual({id: 13})
    vi.restoreAllMocks()
    api({
        savedShafts: [
            {id: 's1', block: 'b1'},
            {id: '__fp__', ...slots},
        ],
    })
    await expect(copyAggregate(12, input)).rejects.toThrow(/13.*создан/)
})
