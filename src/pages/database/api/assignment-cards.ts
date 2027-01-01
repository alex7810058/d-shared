import {z} from 'zod'

import {sameConfiguration} from '../utils/configuration'
import {nestedItems} from '../utils/nested-elements'
import {defectCatalogId, hasAssignmentMarkers} from '../utils/processor-fulcrum-count'

const links = z.array(z.string())
const sha = z.string().regex(/^[a-f0-9]{64}$/i)

function readCard(value: unknown) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value
    const row = value as Record<string, unknown>
    if (row.id === '__fp__') return row
    const {fulcrums, fulcrum_ids, fulcrumIds, ...card} = row
    const lists = [fulcrumIds, fulcrums, fulcrum_ids].filter((list) => list !== undefined)
    if (!lists.length) return card
    if (!lists.every((list) => sameConfiguration(list, lists[0])))
        throw Error('У дефекта сохранены разные списки опор. Изменения не записаны.')
    const ids = links.safeParse(lists[0])
    if (!ids.success) throw Error('Не удалось прочитать список опор дефекта.')
    return {...card, fulcrumIds: ids.data}
}

/** Принимает все варианты ответа API и оставляет один упорядоченный список у каждой карточки. */
export function assignmentCards(value: unknown) {
    if (value == null) return value
    let rows: unknown
    try {
        rows = typeof value === 'string' ? JSON.parse(value) : value
    } catch (error) {
        throw Error('Не удалось прочитать назначения дефектов.', {cause: error})
    }
    if (!Array.isArray(rows)) throw Error('Не удалось прочитать назначения дефектов.')
    return rows.map(readCard)
}

/** Берёт версию из исходного ответа API, включая подтверждённые сервером назначения. */
export function assignmentGraphVersion(source: Record<string, unknown>) {
    const picker = source.sourceProcessorPicker
    const graph =
        picker && typeof picker === 'object' && 'graphSha256' in picker
            ? picker.graphSha256
            : source.graphSemanticSha256
    const version = sha.safeParse(graph)
    if (version.success) return version.data
    const versions = new Set(
        nestedItems(source.possible_defects).flatMap((card) => {
            const marker = sha.safeParse(card.processorSourceSha256)
            return marker.success ? [marker.data.toUpperCase()] : []
        }),
    )
    if (versions.size === 1) return [...versions][0]
}

const statesForCheck = z.object({
    contractVersion: z.literal(1),
    items: z.array(
        z.object({
            id: z.string(),
            blockId: z.string().optional(),
            stateName: z.string().optional(),
            targetNumber: z.int().min(0).max(65534).nullish().catch(null),
            processorSourceId: z.unknown().optional(),
            processorSourceSha256: z.unknown().optional(),
            fulcrumIds: z.unknown().optional(),
        }),
    ),
})

// Сопоставляем до правок, чтобы снятое в форме назначение не вернулось как самостоятельное ДС.
function statesForValidation(model: unknown, cards: unknown) {
    const parsed = statesForCheck.safeParse(model)
    if (!parsed.success) return {diagnosticStatesForCheck: model}
    const owners = new Map(nestedItems(cards).map((card) => [card.id, card]))
    const targets = []
    const items = []
    for (const ds of parsed.data.items) {
        const card = owners.get(ds.id)
        if (!card || !ds.blockId || card.block !== ds.blockId) {
            items.push(ds)
            continue
        }
        const number = ds.targetNumber === null ? 0 : (ds.targetNumber ?? 0) + 1
        if (number !== (card.number ?? 1) && String(number) !== card.number)
            targets.push({id: ds.id, input: card.number, number})
    }
    return {
        diagnosticStatesForCheck: {contractVersion: 1, items},
        ...(targets.length && {workingTargetsForCheck: targets}),
    }
}

/** Приводит список к формату редактора и исключает внутреннюю модель API из черновика. */
export function withAssignments<T extends Record<string, unknown>>(source: T): T {
    const result = {...source}
    delete result.dies_editable_diagnostic_states
    if (source.possible_defects != null)
        Object.assign(result, {possible_defects: assignmentCards(source.possible_defects)})
    if (source.dies_editable_diagnostic_states != null)
        Object.assign(
            result,
            statesForValidation(source.dies_editable_diagnostic_states, result.possible_defects),
        )
    return result
}

const versionChanges = z.array(
    z.object({
        id: z.string().min(1),
        processorSourceId: z.int().positive(),
        fromSha256: sha,
        toSha256: sha,
    }),
)

/** Учитывает только замены версии, подтверждённые API для этих же назначений. */
export function transferredAssignments(
    expected: unknown[],
    rawChanges: unknown,
    independent = false,
) {
    if (rawChanges === undefined) return expected
    const changes = versionChanges.parse(rawChanges)
    const pending = new Map(changes.map((change) => [change.id, change]))
    const cards = nestedItems(expected)
    if (pending.size !== changes.length || cards.length !== expected.length)
        throw Error('Некорректный список изменений назначений.')
    const result = cards.map((card) => {
        const change = pending.get(card.id)
        if (!change) return card
        if (
            (!independent && card.nativeWorkingDsId !== card.id) ||
            card.processorSourceId !== change.processorSourceId ||
            card.processorSourceSha256 !== change.fromSha256 ||
            change.fromSha256 === change.toSha256
        )
            throw Error('Изменение версии не соответствует назначению эталона.')
        pending.delete(card.id)
        return {...card, processorSourceSha256: change.toSha256}
    })
    if (pending.size) throw Error('В эталоне нет указанного назначения.')
    return result
}

/** После создания API может впервые подтвердить правило и добавить три служебных поля ДС. */
export function createdAssignmentsMatch(expected: unknown[], raw: unknown, version?: string) {
    const saved = assignmentCards(raw)
    if (!saved || saved.length !== expected.length) return false
    const before = nestedItems(expected)
    const after = nestedItems(saved)
    if (before.length !== expected.length || after.length !== saved.length) return false
    return before.every((card, index) => {
        const row = after[index]!
        if (hasAssignmentMarkers(card) || !hasAssignmentMarkers(row))
            return sameConfiguration(card, row)
        const {nativeWorkingDsId, processorSourceId, processorSourceSha256, ...editor} = row
        const graph = sha.safeParse(processorSourceSha256)
        return (
            card.nativeAssignmentRemoved !== true &&
            !!defectCatalogId(card.diag_state_id) &&
            nativeWorkingDsId === card.id &&
            !!defectCatalogId(processorSourceId) &&
            graph.success &&
            (!version || version.toUpperCase() === graph.data.toUpperCase()) &&
            sameConfiguration(card, editor)
        )
    })
}
