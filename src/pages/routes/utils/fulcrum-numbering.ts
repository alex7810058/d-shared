import {z} from 'zod'

import {parseSchema} from '@/shared/lib/validation'

const positive = z
    .union([z.number(), z.string().regex(/^[1-9]\d*$/)])
    .transform(Number)
    .pipe(z.int().positive().refine(Number.isSafeInteger))
const optionalNumber = z
    .union([positive, z.literal(''), z.null()])
    .optional()
    .transform((value) => (typeof value === 'number' ? value : undefined))
const blockSchema = z.object({id: z.string().min(1), first_fulcrum: optionalNumber}).passthrough()
const shaftSchema = z
    .object({
        id: z.string().min(1),
        block: z.string().optional(),
        _fulcrum_placements: z.unknown().optional(),
    })
    .passthrough()
const fulcrumSchema = z
    .object({
        id: z.string().min(1),
        number: optionalNumber,
        block: z.string().optional(),
        shaft: z
            .union([
                z.string(),
                z.object({value: z.string().optional(), id: z.string().optional()}),
            ])
            .optional(),
    })
    .passthrough()

function arrayField<T>(value: unknown, schema: z.ZodType<T>): T[] {
    let input = value
    if (typeof input === 'string') {
        try {
            input = JSON.parse(input) as unknown
        } catch {
            throw new Error('Некорректный JSON конфигурации опор')
        }
    }
    return parseSchema(z.array(schema), input, 'Некорректная конфигурация опор')
}
function unique(values: string[], label: string) {
    if (new Set(values).size !== values.length)
        throw new Error(`Повторяются идентификаторы: ${label}`)
}

/** Определяет номера и устойчивые идентификаторы опор выбранного агрегата. */
export function resolveAggregateFulcrums(data: unknown, uid: number) {
    const rows = parseSchema(z.array(z.object({id: z.int()}).passthrough()), data)
    const matches = rows.filter((row) => row.id === uid)
    if (!Number.isSafeInteger(uid) || uid <= 0 || matches.length !== 1)
        throw new Error('Агрегат отсутствует или неоднозначен')
    const row = matches[0]!
    const blocks = arrayField(row.blocks, blockSchema)
    const shafts = arrayField(row.shafts, shaftSchema)
    const fulcrums = arrayField(row.fulcrums, fulcrumSchema)
    if (!blocks.length || !fulcrums.length) throw new Error('У агрегата нет блоков или опор')
    unique(
        blocks.map((x) => x.id),
        'блоки',
    )
    unique(
        shafts.map((x) => x.id),
        'валы',
    )
    unique(
        fulcrums.map((x) => x.id),
        'опоры',
    )
    const marker = shafts.find((x) => x.id === '__fp__')?._fulcrum_placements
    if (Array.isArray(marker) && marker.length) throw new Error('Некорректная карта номеров опор')
    const map =
        marker == null || Array.isArray(marker)
            ? {}
            : parseSchema(
                  z.record(z.string(), z.unknown()),
                  marker,
                  'Некорректная карта номеров опор',
              )
    const resolved = fulcrums.map((f) => {
        const shaftId = typeof f.shaft === 'string' ? f.shaft : f.shaft?.value || f.shaft?.id
        const shaft = shafts.find((s) => s.id === shaftId && s.id !== '__fp__')
        const label = f.number === undefined ? `«${f.id}»` : `№${f.number}`
        // Опора может принадлежать блоку непосредственно, без привязки к валу.
        if (shaftId && !shaft)
            throw new Error(
                `Не найден вал опоры ${label}. Проверьте её привязку к валу в конфигурации агрегата.`,
            )
        const blockId = shaft?.block || f.block
        if (!blockId || !blocks.some((b) => b.id === blockId))
            throw new Error(
                `Не найден блок опоры ${label}. Выберите блок для этой опоры в конфигурации агрегата.`,
            )
        const entry = map[f.id]
        const stored =
            entry === undefined
                ? undefined
                : parseSchema(
                      z.object({number: optionalNumber}).passthrough(),
                      entry,
                      'Некорректный номер опоры',
                  ).number
        if (f.number !== undefined && stored !== undefined && f.number !== stored)
            throw new Error('Конфликт номеров опоры и сохранённой конфигурации')
        return {
            fulcrumId: f.id,
            blockId,
            number: f.number ?? stored,
            source: f.number !== undefined ? 'fulcrum.number' : 'shafts.__fp__.number',
        }
    })
    const count = resolved.filter((x) => x.number !== undefined).length
    if (count > 0 && count !== resolved.length) throw new Error('Номера заданы только части опор')
    if (!count) {
        const lastByBlock = new Map<string, number>()
        blocks.forEach((block, index) => {
            const items = resolved.filter((item) => item.blockId === block.id)
            if (!items.length) return
            const previous = index > 0 ? lastByBlock.get(blocks[index - 1]!.id) : undefined
            if (previous === undefined && block.first_fulcrum === undefined)
                throw new Error('Не указан первый номер опоры блока')
            const first =
                previous === undefined
                    ? block.first_fulcrum!
                    : Math.max(block.first_fulcrum ?? previous + 1, previous + 1)
            items.forEach((item, i) => {
                item.number = first + i
                item.source = 'blocks.first_fulcrum+order'
            })
            lastByBlock.set(block.id, first + items.length - 1)
        })
    }
    const result = resolved
        .map((item) => ({
            ...item,
            number: parseSchema(positive, item.number, 'Некорректный номер опоры'),
        }))
        .sort((a, b) => a.number - b.number)
    if (new Set(result.map((item) => item.number)).size !== result.length)
        throw new Error('Номера опор пересекаются')
    return {uid, fulcrumNumbers: result.map((item) => item.number), fulcrums: result}
}
