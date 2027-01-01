import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'
import {parseSchema} from '@/shared/lib/validation'

import type {LegacyCreationAggregate} from '../model/legacy-creation'
import {resolveAggregateFulcrums} from '../utils/fulcrum-numbering'
import {routeIdSchema} from './schemas'

const aggregateRows = z.array(z.object({id: z.int()}).passthrough(), {
    error: 'Не удалось загрузить список агрегатов',
})
const identity = z.object({
    unitid: z.string().trim().min(1),
    name: z.string().trim().min(1),
})
const idText = z.string().min(1)
const firstNumber = z
    .union([
        z.int().positive(),
        z
            .string()
            .regex(/^[1-9]\d*$/)
            .transform(Number)
            .pipe(z.int().positive()),
        z.literal(''),
        z.null(),
    ])
    .optional()
const emptyBlocks = z.array(z.object({id: idText, first_fulcrum: firstNumber}))
const emptyShafts = z.array(
    z.object({
        id: idText,
        block: z.string().optional(),
        _fulcrum_placements: z.unknown().optional(),
    }),
)

function configurationValue(value: unknown): unknown {
    if (typeof value !== 'string') return value
    try {
        return JSON.parse(value) as unknown
    } catch {
        throw new Error('Некорректный JSON конфигурации опор')
    }
}

export function isVerifiedEmptyConfiguration(row: Record<string, unknown>): boolean {
    const fulcrums = configurationValue(row.fulcrums)
    if (!Array.isArray(fulcrums) || fulcrums.length !== 0) return false
    const blocks = parseSchema(
        emptyBlocks,
        configurationValue(row.blocks),
        'Некорректная конфигурация блоков',
    )
    const shafts = parseSchema(
        emptyShafts,
        configurationValue(row.shafts),
        'Некорректная конфигурация валов',
    )
    const blockIds = new Set(blocks.map((block) => block.id))
    if (
        blockIds.size !== blocks.length ||
        new Set(shafts.map((shaft) => shaft.id)).size !== shafts.length
    )
        throw new Error('Повторяются идентификаторы блоков или валов')
    for (const shaft of shafts) {
        if (shaft.id !== '__fp__' && (!shaft.block || !blockIds.has(shaft.block)))
            throw new Error('Не найден блок вала в конфигурации агрегата')
        if (shaft.id === '__fp__' && shaft._fulcrum_placements != null) {
            const map = shaft._fulcrum_placements
            if (typeof map !== 'object' || Object.keys(map).length !== 0)
                throw new Error('Карта номеров содержит ссылки на отсутствующие опоры')
        }
    }
    return true
}

/** Читает имя и конфигурацию одного выбранного агрегата для штатного создания маршрута. */
export function getCreationAggregate(uid: number): Promise<LegacyCreationAggregate> {
    const id = parseSchema(routeIdSchema, uid)
    return diezApi.request(
        {iface: apiIfaces.unit, method: apiMethods.getList, where: `id = ${id}`},
        (data) => {
            const matches = parseSchema(aggregateRows, data).filter((row) => row.id === id)
            if (matches.length !== 1) throw new Error('Агрегат отсутствует или неоднозначен')
            const row = parseSchema(
                identity,
                matches[0],
                'Не удалось получить сведения о выбранном агрегате',
            )
            const fulcrumNumbers = isVerifiedEmptyConfiguration(matches[0]!)
                ? []
                : resolveAggregateFulcrums(data, id).fulcrumNumbers.filter(
                      (number) => number <= 1000,
                  )
            return {
                uid: id,
                name: `${row.unitid} -${row.name}`,
                fulcrumNumbers,
            }
        },
    )
}
