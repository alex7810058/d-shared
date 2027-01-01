import {apiIfaces, apiMethods, ApiResponseError} from '@/shared/api'

import type {AggregateDraft} from '../../api/aggregate-draft-api'
import {mockShaftApi} from './middle-shaft'
import {processorGraph, processorRule, resolvedProcessors} from './processor-choices'

const legacy = [
    {id: 'old', name: 'Общий', fulcrumIds: ['f2', 'f1'], diag_state_id: 10, custom: 42},
    {id: 'one', name: 'Старый', fulcrumIds: ['f2'], diag_state_id: 10},
    {id: 'empty', name: 'Без опор', fulcrumIds: []},
]
export const unit = {
    id: 12,
    name: 'Агрегат',
    deleted_at: null,
    blocks: [
        {id: 'a', name: 'Мотор', first_shaft: '1', first_fulcrum: '1'},
        {id: 'b', name: 'Насос', first_shaft: '2', first_fulcrum: '2'},
    ],
    shafts: [{id: 's', block: 'a', number: '1'}],
    transmissions: [],
    fulcrums: [
        {id: 'f1', block: 'a', shaft: 's', number: 1},
        {id: 'f2', block: 'b', number: 2},
    ],
    possible_defects: [
        {
            id: 'first',
            block: 'a',
            name: 'Износ',
            diag_state_id: 10,
            fulcrumIds: ['f2'],
            is_active: true,
            number: '3',
        },
        {
            id: 'other',
            block: 'b',
            name: 'Нагрев',
            diag_state_id: 99,
            fulcrumIds: ['f1'],
            is_active: false,
        },
        ...legacy,
    ],
}
const processors = ['Износ', 'Перекос', 'Трещина на опорной раме'].map((name, i) => ({
    id: 10 + i,
    name,
    catalog_id: 1,
    catalog_category_id: null,
    parent_id: null,
    order_index: i,
    path: null,
    ciid: null,
    details: null,
    deleted_at: null,
}))
/** Подменяет справочник и операции агрегата с однократным отказом записи или чтения. */
export function mockDefectApi(initial: AggregateDraft = unit) {
    const {request} = mockShaftApi(false, initial)
    const transport = request.getMockImplementation()!
    let failure: 'update' | 'afterUpdate' | 'read' | undefined
    let refusal = ''
    const graph = processorGraph(
        processors.map((card, i) => processorRule(41 + i, card.name, 0, i === 1 ? 2 : 1)),
        processors.map((card, i) => [card.id, [41 + i]]),
    )
    request.mockImplementation(async (args, parse) => {
        if (args.method === apiMethods.getReferenceDefects) return parse(graph)
        if (args.iface === apiIfaces.catalog)
            return parse([
                {
                    id: 1,
                    cid: '_DS_MAIN',
                    type: 'diag_state',
                    name: 'Основные',
                    description: null,
                    is_editable_by_user: false,
                },
            ])
        if (args.iface === apiIfaces.catalogCategory) return parse([])
        if (args.iface === apiIfaces.catalogItem) return parse(processors.toReversed())
        if (
            args.iface === apiIfaces.unit &&
            args.method === apiMethods.getList &&
            failure === 'read'
        ) {
            failure = undefined
            throw new ApiResponseError('Сбой чтения')
        }
        if (args.iface === apiIfaces.unit && args.method === apiMethods.update) {
            if (failure === 'update') {
                failure = undefined
                throw new ApiResponseError(refusal)
            }
            if (failure === 'afterUpdate') failure = 'read'
            const data = args.data as Record<string, unknown>
            if (typeof data.possible_defects === 'string') {
                const resolved = resolvedProcessors(data)
                return transport(
                    {...args, data: {...data, possible_defects: JSON.stringify(resolved)}},
                    parse,
                )
            }
        }
        return transport(args, parse)
    })
    return {
        request,
        graph,
        removeOnServer: () =>
            transport(
                {
                    iface: apiIfaces.unit,
                    method: apiMethods.update,
                    data: {
                        id: unit.id,
                        possible_defects: JSON.stringify(unit.possible_defects.slice(1)),
                    },
                },
                (value) => value,
            ),
        refuse: (message = 'Сервер отклонил запись') => {
            refusal = message
            failure = 'update'
        },
        failReload: () => {
            failure = 'afterUpdate'
        },
    }
}
