import type {CatalogItemBase} from '@/entities/catalog'

import {
    bearingRollingGeometryFields,
    bearingSlideGeometryGroups,
    isClearance,
} from './geometry-fields'
import {bearingKindFromDetails, isBearingCoefficientFirm, readBearingNumber} from './mappers'
import type {BearingKind} from './types'

export const analogFields = {
    rolling: [{title: '', fields: bearingRollingGeometryFields}],
    slide: bearingSlideGeometryGroups,
}

type AnalogField = (typeof analogFields)[BearingKind][number]['fields'][number]
export type BearingAnalogKey = AnalogField[0]
export type BearingAnalogSource = 'catalog' | 'configuration'
export type BearingAnalogItem = Pick<CatalogItemBase, 'id' | 'name' | 'details' | 'path'> & {
    firmName?: string
}

const integerFields = new Set<BearingAnalogKey>([
    'rollers_cnt',
    'journal_pad_cnt',
    'thrust_pad_cnt',
])
const positiveFields = new Set<BearingAnalogKey>([
    'd_in_mm',
    'd_out_mm',
    'd_roller_mm',
    'rollers_cnt',
    'd_shaft_mm',
])

export type BearingAnalogValues = {
    enabled: Partial<Record<BearingAnalogKey, boolean>>
    values: Partial<Record<BearingAnalogKey, string>>
}

type Criterion = {key: BearingAnalogKey; value: number}

/** Собирает включённые условия с учётом правила обработки нулей в выбранном разделе. */
export function readBearingAnalogFilter(
    kind: BearingKind,
    {enabled, values}: BearingAnalogValues,
    source: BearingAnalogSource,
): {criteria: Criterion[]; invalidKey?: BearingAnalogKey} {
    const criteria: Criterion[] = []
    for (const {fields} of analogFields[kind]) {
        for (const [key] of fields) {
            if (!enabled[key] || !values[key]?.trim()) continue
            const value = readBearingNumber(values[key])
            if (
                value === undefined ||
                (source === 'catalog' && integerFields.has(key) && !Number.isSafeInteger(value))
            )
                return {criteria, invalidKey: key}
            if (isClearance(key) && value === 0) continue
            if (source === 'catalog' ? positiveFields.has(key) && value <= 0 : value === 0) continue
            criteria.push({key, value})
        }
    }
    return {criteria}
}

/** Читает характеристики модели для сравнения и предпросмотра. */
export function bearingAnalogDetails(details: BearingAnalogItem['details']) {
    return details && typeof details === 'object' && !Array.isArray(details) ? details : {}
}

export type BearingAnalogResult = {item: BearingAnalogItem; context?: string}

/** Ищет совпадения по классу и всем заданным характеристикам. */
export function findBearingAnalogs(
    items: readonly BearingAnalogItem[],
    kind: BearingKind,
    criteria: readonly Criterion[],
    source: BearingAnalogSource,
): BearingAnalogResult[] {
    const matches = items.filter((item) => {
        if (source === 'catalog' && kind === 'rolling' && isBearingCoefficientFirm(item.firmName))
            return false
        const details = bearingAnalogDetails(item.details)
        const itemKind = source === 'catalog' ? bearingKindFromDetails(item.details) : details.kind
        return (
            itemKind === kind &&
            criteria.every(({key, value}) => readBearingNumber(details[key]) === value)
        )
    })

    const nameCounts = new Map<string, number>()
    for (const {name} of matches) {
        nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1)
    }
    return matches.map((item) => ({
        item,
        context:
            nameCounts.get(item.name) === 1 ? undefined : (item.firmName ?? item.path ?? undefined),
    }))
}
