import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'
import {parseApiResponse} from '@/shared/api/diez/utils/utils'

import {aggregateDraftApi} from '../api/aggregate-draft-api'
import {fulcrumApi} from '../api/fulcrum-api'
import {removeItem} from '../utils/draft-remove-item'
import {restoreFulcrumNumbers} from '../utils/fulcrum-numbering'
import {removalPreview} from './fixtures/shaft-removal'

afterEach(() => vi.restoreAllMocks())

const original = {
    id: 12,
    deleted_at: null,
    name: 'Насос',
    blocks: [{id: 'b', custom: 'keep'}],
    shafts: [],
    fulcrums: [],
    transmissions: [{id: 't', custom: 42}],
}

test('передаёт сообщение об отказе сервера при записи конфигурации', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async ({method}, parse) => {
        if (method === apiMethods.getList) return parse([original])
        if (method === apiMethods.prepareAggregateFulcrums)
            return parse({
                contractVersion: 1,
                uid: 12,
                fulcrums: [],
                fulcrumCount: 0,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {blocks: original.blocks, shafts: [], fulcrums: []},
            })
        if (method === apiMethods.update)
            return parseApiResponse({
                Success: false,
                Message: 'Сервер отклонил изменение маршрута',
            }) as never
        throw Error('Неожиданный запрос')
    })
    await expect(aggregateDraftApi.save(original, {...original, name: 'Изменено'})).rejects.toThrow(
        'Сервер отклонил изменение маршрута',
    )
})

test('удаление блока с пересчётом связанных опор доходит до сервера', async () => {
    const current = {
        ...original,
        blocks: [{id: 'b'}, {id: 'other'}],
        fulcrums: [
            {id: 'f', block: 'b'},
            {id: 'g', block: 'other', number: '2'},
        ],
        bearings: [{id: 'bearing', fulcrum: 'g'}],
    }
    const draft = {
        ...current,
        blocks: [{id: 'other'}],
        fulcrums: [{id: 'g', block: 'other', number: '1'}],
    }
    vi.spyOn(diezApi, 'request').mockImplementation(async ({method, data}, parse) => {
        if (method === apiMethods.getList) return parse([current])
        if (method === apiMethods.previewShaftRemoval) return parse(removalPreview(12, null, data))
        if (method === apiMethods.prepareAggregateFulcrums)
            return parse({
                contractVersion: 1,
                uid: 12,
                fulcrums: [],
                fulcrumCount: 0,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {blocks: draft.blocks, shafts: [], fulcrums: []},
            })
        if (method === apiMethods.update)
            return parseApiResponse({
                Success: false,
                Message: 'Сервер отклонил удаление блока',
            }) as never
        throw Error('Неожиданный запрос')
    })
    await expect(aggregateDraftApi.save(current, draft)).rejects.toThrow(
        'Сервер отклонил удаление блока',
    )
})

test('удаление опоры вместе с валом доходит до подготовки после снятия связей', async () => {
    const current = {
        ...original,
        blocks: [{id: 'b', name: 'Блок', first_fulcrum: '1'}],
        shafts: [{id: 's', block: 'b'}],
        fulcrums: [{id: 'f', shaft: 's', number: '1'}],
        bearings: [{id: 'bearing', fulcrum: 'f'}],
        possible_defects: [{id: 'd', fulcrumIds: ['f']}],
    }
    const draft = removeItem(current, 'shafts', 's')
    vi.spyOn(diezApi, 'request').mockImplementation(async (_args, parse) => parse([current]))
    vi.spyOn(fulcrumApi, 'prepare').mockRejectedValue(Error('prepare reached'))
    await expect(aggregateDraftApi.save(current, draft)).rejects.toThrow('prepare reached')
})

test('текстовое совпадение с ID вала не блокирует запись его удаления', async () => {
    const current = {
        ...original,
        blocks: [{id: 'b', first_fulcrum: '1'}],
        shafts: [{id: 's', block: 'b'}],
        fulcrums: [{id: 'f', shaft: 's', number: '1'}],
    }
    const removed = removeItem(current, 'shafts', 's')
    const draft = {...removed, blocks: [{...removed.blocks[0]!, name: 's'}]}
    vi.spyOn(diezApi, 'request').mockImplementation(async (_args, parse) => parse([current]))
    const prepare = vi
        .spyOn(fulcrumApi, 'prepare')
        .mockRejectedValue(Error('Подготовка недоступна'))
    await expect(aggregateDraftApi.save(current, draft)).rejects.toThrow('Подготовка недоступна')
    expect(prepare).toHaveBeenCalledWith(draft)
})

test('передаёт удаление опоры и подшипника вместе с изменённым дефектом', async () => {
    const current = {
        ...original,
        blocks: [{id: 'b', name: 'Блок', first_fulcrum: '1'}],
        shafts: [{id: 's', block: 'b'}],
        fulcrums: [{id: 'f', shaft: 's', number: '1'}],
        bearings: [{id: 'bearing', fulcrum: 'f'}],
        possible_defects: [{id: 'd', fulcrumIds: ['f']}],
    }
    const draft = removeItem(current, 'shafts', 's')
    let stored: Record<string, unknown> = current
    let sent: Record<string, unknown> | undefined
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.previewShaftRemoval)
            return parse(removalPreview(12, null, args.data))
        if (args.method === apiMethods.getProperties)
            return parse({
                contractVersion: 3,
                id: 12,
                properties: {masterShaftNo: null},
                availableMasterShafts: [],
            })
        if (args.method === 'getList') return parse([structuredClone(stored)])
        if (args.method === 'prepareAggregateFulcrums')
            return parse({
                contractVersion: 1,
                uid: 12,
                fulcrums: [],
                fulcrumCount: 0,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {
                    blocks: draft.blocks,
                    shafts: draft.shafts,
                    fulcrums: draft.fulcrums,
                },
            })
        if (args.iface === 'unit' && args.method === 'update') {
            const data = args.data as Record<string, unknown>
            sent = data
            stored = {
                ...stored,
                ...data,
                transmissions: JSON.parse(String(data.transmissions)),
                bearings: JSON.parse(String(data.bearings)),
                possible_defects: JSON.parse(String(data.possible_defects)),
            }
            return parse({id: 12})
        }
        throw Error('Неожиданный запрос')
    })
    const rows = await aggregateDraftApi.save(current, draft)
    const reopened = aggregateDraftApi.parse(rows, 12)
    expect(reopened.fulcrums).toEqual([])
    expect(reopened.bearings).toEqual([])
    expect(reopened.possible_defects).toEqual([{id: 'd', fulcrumIds: []}])
    expect(sent?.bearings).toBe('[]')
    expect(request.mock.calls.filter(([args]) => args.method === 'update')).toHaveLength(1)
})

test('сохраняет новую опору агрегата с маршрутами', async () => {
    const current = {...original, blocks: [{id: 'b', first_fulcrum: '1'}]}
    const fulcrum = {id: 'f', block: 'b', shaft: '', number: '1'}
    const draft = {...current, fulcrums: [fulcrum]}
    const resolved = {
        uid: 12,
        fulcrumCount: 1,
        fulcrums: [{fulcrumId: 'f', blockId: 'b', number: 1}],
    }
    let stored: typeof draft = current
    const request = vi
        .spyOn(diezApi, 'request')
        .mockImplementation(async ({method, data}, parse) => {
            if (method === apiMethods.getList) return parse([stored])
            if (method === apiMethods.getMeasureRoutes || method === apiMethods.getDiagnosticRoutes)
                return parse([{id: 1}])
            if (method === apiMethods.prepareAggregateFulcrums)
                return parse({
                    ...resolved,
                    contractVersion: 1,
                    warnings: [],
                    databaseWritePerformed: false,
                    deviceWritePerformed: false,
                    unitTopologyForSave: {
                        blocks: draft.blocks,
                        shafts: draft.shafts,
                        fulcrums: draft.fulcrums,
                    },
                })
            if (method === apiMethods.update) {
                stored = {...stored, fulcrums: (data as {fulcrums: typeof draft.fulcrums}).fulcrums}
                return parse({id: 12})
            }
            throw Error('Неожиданный запрос')
        })

    const rows = await aggregateDraftApi.save(current, draft)

    expect(aggregateDraftApi.parse(rows, 12).fulcrums).toEqual([fulcrum])
    expect(request.mock.calls.map(([args]) => args.method)).not.toContain(
        apiMethods.getMeasureRoutes,
    )
    expect(request.mock.calls.map(([args]) => args.method)).not.toContain(
        apiMethods.getDiagnosticRoutes,
    )
})

test('сохранение имени не удаляет существующий дефект без процессора', async () => {
    const current = {...original, possible_defects: [{id: 'legacy', name: 'Старый дефект'}]}
    const draft = {...current, name: 'Новое имя'}
    let written = false
    let sent: Record<string, unknown> | undefined
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === 'getList') return parse([written ? draft : current])
        if (args.method === 'prepareAggregateFulcrums')
            return parse({
                contractVersion: 1,
                uid: 12,
                fulcrums: [],
                fulcrumCount: 0,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {blocks: draft.blocks, shafts: [], fulcrums: []},
            })
        if (args.iface === 'unit' && args.method === 'update') {
            sent = args.data as Record<string, unknown>
            written = true
            return parse({id: 12})
        }
        throw Error('Неожиданный запрос')
    })
    await expect(aggregateDraftApi.save(current, draft)).resolves.toBeDefined()
    expect(sent?.possible_defects).toBeUndefined()
})

test('изменение дефектов сохраняет существующие неполные записи', async () => {
    const current = {
        ...original,
        possible_defects: [
            {id: 'legacy', name: 'Старый дефект'},
            {id: 'existing', name: 'Существующий', diag_state_id: 5, fulcrumIds: ['f']},
        ],
    }
    const draft = {
        ...current,
        possible_defects: [
            ...current.possible_defects,
            {id: 'new', name: 'Новый', diag_state_id: 10, fulcrums: ['f']},
        ],
    }
    let written: unknown
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === 'getList')
            return parse([{...current, possible_defects: written ?? current.possible_defects}])
        if (args.method === 'prepareAggregateFulcrums')
            return parse({
                contractVersion: 1,
                uid: 12,
                fulcrums: [],
                fulcrumCount: 0,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {blocks: draft.blocks, shafts: [], fulcrums: []},
            })
        if (args.iface === 'unit' && args.method === 'update') {
            written = JSON.parse(String((args.data as Record<string, unknown>).possible_defects))
            return parse({id: 12})
        }
        throw Error('Неожиданный запрос')
    })
    await aggregateDraftApi.save(current, draft)
    expect(written).toEqual(
        expect.arrayContaining([expect.objectContaining({id: 'legacy', name: 'Старый дефект'})]),
    )
    expect(written).toEqual(
        expect.arrayContaining([
            {id: 'existing', name: 'Существующий', diag_state_id: 5, fulcrumIds: ['f']},
        ]),
    )
})

test('сохраняет принадлежность дефекта к блоку вместе с опорами разных блоков', async () => {
    const current = {...original, possible_defects: []}
    const draft = {
        ...current,
        possible_defects: [
            {id: 'd', block: 'b', diag_state_id: 10, name: 'Дефект', fulcrumIds: ['f1', 'f2']},
        ],
    }
    const expected = [
        {
            id: 'd',
            block: 'b',
            diag_state_id: 10,
            name: 'Дефект',
            fulcrumIds: ['f1', 'f2'],
            is_active: true,
        },
    ]
    let written: unknown = null
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === 'getList') return parse([{...current, possible_defects: written ?? []}])
        if (args.method === 'prepareAggregateFulcrums')
            return parse({
                contractVersion: 1,
                uid: 12,
                fulcrums: [],
                fulcrumCount: 0,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {blocks: draft.blocks, shafts: [], fulcrums: []},
            })
        if (args.iface === 'unit' && args.method === 'update') {
            written = JSON.parse(String((args.data as Record<string, unknown>).possible_defects))
            return parse({id: 12})
        }
        throw Error('Неожиданный запрос')
    })
    await aggregateDraftApi.save(current, draft)
    expect(written).toEqual(expected)
    expect(request.mock.calls.filter(([args]) => args.method === 'update')).toHaveLength(1)
})

test('восстановление отсутствующего номера не считается изменением связанной опоры', async () => {
    const unit = {
        ...original,
        blocks: [{id: 'b', first_fulcrum: '1'}],
        shafts: [{id: 's', block: 'b'}],
        fulcrums: [{id: 'f', shaft: 's'}],
        bearings: [{id: 'bearing', fulcrum: 'f'}],
    }
    vi.spyOn(diezApi, 'request').mockImplementation(async (_args, parse) => parse([unit]))
    vi.spyOn(fulcrumApi, 'prepare').mockRejectedValue(Error('prepare reached'))
    await expect(aggregateDraftApi.save(unit, restoreFulcrumNumbers(unit))).rejects.toThrow(
        'prepare reached',
    )
})

test('изменение номера связанной опоры передаётся на проверку API', async () => {
    const unit = {
        ...original,
        blocks: [{id: 'b', first_fulcrum: '1'}],
        shafts: [{id: 's', block: 'b'}],
        fulcrums: [
            {id: 'f', shaft: 's', number: '5'},
            {id: 'g', shaft: 's'},
        ],
        bearings: [{id: 'bearing', fulcrum: 'f'}],
    }
    const request = vi.spyOn(diezApi, 'request').mockRejectedValue(Error('TARGET_POINT_COLLISION'))
    const restored = restoreFulcrumNumbers(unit)
    const draft = {
        ...restored,
        fulcrums: restored.fulcrums.map((item) =>
            item.id === 'f' ? {...item, number: '1'} : item,
        ),
    }
    await expect(aggregateDraftApi.save(unit, draft)).rejects.toThrow('номер уже занят')
    expect(request.mock.calls.map(([r]) => r)).toMatchObject([
        {
            method: apiMethods.previewFulcrumRenumber,
            data: {
                id: 12,
                changes: [{fulcrumId: 'f', expectedOldNumber: 5, newNumber: 1}],
                blockStarts: [],
            },
        },
    ])
})

test('пометки остаются в маркере валов после общей записи и повторного чтения', async () => {
    const draft = {
        ...original,
        shafts: [
            {
                id: '__fp__',
                _fulcrum_placements: {},
                _texts: [
                    {
                        id: 'note',
                        text: 'Фундамент',
                        placement: {functional: '(10%, 10%)(30%, 30%)'},
                    },
                ],
            },
        ],
    }
    let written = false
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === 'getList') return parse([written ? draft : original])
        if (args.method === 'prepareAggregateFulcrums')
            return parse({
                contractVersion: 1,
                uid: 12,
                fulcrums: [],
                fulcrumCount: 0,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {
                    blocks: draft.blocks,
                    shafts: draft.shafts,
                    fulcrums: draft.fulcrums,
                },
            })
        if (args.iface === 'unit' && args.method === 'update') {
            written = true
            return parse({id: 12})
        }
        throw Error('Неожиданный запрос')
    })
    await aggregateDraftApi.save(original, draft)
    expect(
        request.mock.calls.find(([args]) => args.iface === 'unit' && args.method === 'update')?.[0]
            .data,
    ).toMatchObject({shafts: draft.shafts})
})

test('сохраняет весь черновик одной записью и проверяет повторное чтение', async () => {
    const draft = {
        ...original,
        name: 'Новый насос',
        bearings: [{id: 'be', fulcrum: 'f', custom: 42}],
        supplements: [{id: 'su', shaft: 'sh', nblades: '8'}],
        transmissions: [{id: 't', custom: 42, name: 'Передача'}],
    }
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === 'getList')
            return parse([
                request.mock.calls.filter(([call]) => call.method === 'update').length
                    ? draft
                    : original,
            ])
        if (args.method === 'prepareAggregateFulcrums')
            return parse({
                contractVersion: 1,
                uid: 12,
                fulcrums: [],
                fulcrumCount: 0,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {blocks: draft.blocks, shafts: [], fulcrums: []},
            })
        if (args.method === 'update') return parse({id: 12})
        throw Error('Неожиданный запрос')
    })
    await aggregateDraftApi.save(original, draft)
    const writes = request.mock.calls.filter(([args]) => args.method === 'update')
    expect(writes).toHaveLength(1)
    expect(writes[0]?.[0].data).toMatchObject({
        id: 12,
        name: 'Новый насос',
        blocks: draft.blocks,
        shafts: [],
        fulcrums: [],
        transmissions: JSON.stringify(draft.transmissions),
        bearings: JSON.stringify(draft.bearings),
        supplements: JSON.stringify(draft.supplements),
        fulcrumPreparationContractVersion: 1,
    })
})

test('продолжает подготовку записи, если сохранённая конфигурация изменилась', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_args, parse) =>
        parse([{...original, name: 'Чужое изменение'}]),
    )
    const prepare = vi
        .spyOn(fulcrumApi, 'prepare')
        .mockRejectedValue(Error('Подготовка недоступна'))
    await expect(
        aggregateDraftApi.save(original, {...original, name: 'Моё изменение'}),
    ).rejects.toThrow('Подготовка недоступна')
    expect(prepare).toHaveBeenCalledWith({...original, name: 'Моё изменение'})
})

test('возвращает перечитанные данные без сравнения с отправленным черновиком', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === 'getList') return parse([original])
        if (args.method === 'prepareAggregateFulcrums')
            return parse({
                contractVersion: 1,
                uid: 12,
                fulcrums: [],
                fulcrumCount: 0,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {blocks: original.blocks, shafts: [], fulcrums: []},
            })
        if (args.method === 'update') return parse({id: 12})
        throw Error('Неожиданный запрос')
    })
    await expect(
        aggregateDraftApi.save(original, {...original, name: 'Новое имя'}),
    ).resolves.toEqual([original])
    expect(request.mock.calls.filter(([args]) => args.method === 'update')).toHaveLength(1)
})

test('ошибка ответа на запись оставляет результат неопределённым', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === 'getList') return parse([original])
        if (args.method === 'prepareAggregateFulcrums')
            return parse({
                contractVersion: 1,
                uid: 12,
                fulcrums: [],
                fulcrumCount: 0,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {blocks: original.blocks, shafts: [], fulcrums: []},
            })
        throw Error('Соединение потеряно')
    })
    await expect(
        aggregateDraftApi.save(original, {...original, name: 'Новое имя'}),
    ).rejects.toThrow('Обновите данные перед повтором')
})

test('отказ изменить номер существующей опоры сохраняет причину отказа', async () => {
    const refusal = Error('FULCRUM_RENUMBER_REQUIRES_ATOMIC_OPERATION: f1 1->2')
    vi.spyOn(fulcrumApi, 'prepare').mockResolvedValue({
        contractVersion: 1,
        uid: 12,
        fulcrums: [],
        fulcrumCount: 0,
        warnings: [],
        databaseWritePerformed: false,
        deviceWritePerformed: false,
        unitTopologyForSave: {blocks: original.blocks, shafts: [], fulcrums: []},
    })
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.getList) return parse([original])
        throw refusal
    })

    await expect(
        aggregateDraftApi.save(original, {...original, name: 'Новое имя'}),
    ).rejects.toMatchObject({
        message: 'Для перенумерации сохранённых опор нужна отдельная операция.',
        cause: refusal,
    })
})

test('изменение опор при наличии подшипников передаётся в API', async () => {
    const current = {
        ...original,
        bearings: [{id: 'bearing', fulcrum: 'f'}],
        supplements: [],
        possible_defects: [],
    }
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === 'getList') return parse([current])
        throw Error('Запись недопустима')
    })
    vi.spyOn(fulcrumApi, 'prepare').mockRejectedValue(Error('prepare reached'))
    await expect(
        aggregateDraftApi.save(current, {...current, fulcrums: [{id: 'f', block: 'b'}]}),
    ).rejects.toThrow('prepare reached')
    expect(request.mock.calls.some(([args]) => args.method === 'getList')).toBe(true)
})

test('чувствительность опоры не меняет связи существующего подшипника', async () => {
    const current = {
        ...original,
        bearings: [{id: 'be', fulcrum: 'f'}],
        supplements: [],
        possible_defects: [],
        fulcrums: [{id: 'f', block: 'b', number: 1, verticalSensitivity: '0'}],
    }
    const draft = {...current, fulcrums: [{...current.fulcrums[0]!, verticalSensitivity: '12'}]}
    let written = false
    vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.method === 'getList') return parse([written ? draft : current])
        if (args.method === 'prepareAggregateFulcrums')
            return parse({
                contractVersion: 1,
                uid: 12,
                fulcrums: [{fulcrumId: 'f', blockId: 'b', number: 1}],
                fulcrumCount: 1,
                warnings: [],
                databaseWritePerformed: false,
                deviceWritePerformed: false,
                unitTopologyForSave: {blocks: draft.blocks, shafts: [], fulcrums: draft.fulcrums},
            })
        if (args.method === 'update') {
            written = true
            return parse({id: 12})
        }
        throw Error('Неожиданный запрос')
    })
    await expect(aggregateDraftApi.save(current, draft)).resolves.toBeDefined()
    expect(written).toBe(true)
})
