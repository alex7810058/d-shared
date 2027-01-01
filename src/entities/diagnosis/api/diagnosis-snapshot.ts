import {z} from 'zod'

import type {Diagnosis, DiagnosisDefect} from '../model/diagnosis'

const id = z.string().trim().min(1)
const blockNames = z.array(
    z.object({
        blockId: id,
        originalName: z.string().min(1),
        name: id,
        legacy: z.literal(true).optional(),
    }),
)
const ordered = z.object({id, order: z.int().positive()})
const snapshot = z.object({
    blocks: z.array(ordered.extend({name: z.string()})),
    fulcrums: z.array(ordered.extend({blockId: id, pointNo: z.int().positive()})),
    diagnosticStates: z.array(
        ordered.extend({
            blockId: id,
            fulcrumIds: z.array(id),
            configuredStateOffset: z.int(),
            targetNumber: z.int().nonnegative().optional(),
        }),
    ),
})

function byConfigurationOrder(a: {order?: number}, b: {order?: number}) {
    return (a.order ?? Number.MAX_SAFE_INTEGER) - (b.order ?? Number.MAX_SAFE_INTEGER)
}

function diagnosisSnapshot(value: unknown) {
    if (value == null) return null
    const parsed = snapshot.safeParse(value)
    if (!parsed.success) return null
    const {blocks, fulcrums, diagnosticStates} = parsed.data
    const owners = new Map(blocks.map((b) => [b.id, b]))
    const defects = new Map(diagnosticStates.map((d) => [d.configuredStateOffset, d]))
    if (owners.size !== blocks.length || defects.size !== diagnosticStates.length) return null
    return {owners, defects, fulcrums: fulcrums.sort(byConfigurationOrder)}
}

/** Собирает блоки диагноза по снимку расчёта. Только старый архив группируется по имени. */
export function diagnosisGroups(value: unknown, blocks: Diagnosis['blocks']) {
    const config = diagnosisSnapshot(value)
    const legacy = value == null
    let incomplete = !legacy && !config
    function blockFor(ownerId: string | null | undefined, archiveName: string | null | undefined) {
        const owner = ownerId ? config?.owners.get(ownerId) : undefined
        const name = owner?.name ?? (legacy ? archiveName : null) ?? 'Блок не указан'
        if (!owner && (!legacy || !archiveName)) incomplete = true
        let block = blocks.find((b) => (owner ? b.id === owner.id : !b.id && b.name === name))
        if (!block) {
            block = {...owner, name, defects: []}
            blocks.push(block)
        }
        return block
    }
    function defectAt(offset: number | null | undefined, archiveName: string | null | undefined) {
        const state = offset != null ? config?.defects.get(offset) : undefined
        const block = blockFor(state?.blockId, archiveName)
        const identity: Pick<DiagnosisDefect, 'id' | 'order' | 'fulcrumIds' | 'targetNumber'> =
            state
                ? {
                      id: state.id,
                      order: state.order,
                      fulcrumIds: state.fulcrumIds,
                      ...(state.targetNumber ? {targetNumber: state.targetNumber} : {}),
                  }
                : {}
        return {block, identity}
    }
    function orderedBlocks(labels?: unknown) {
        if (config) {
            blocks.sort(byConfigurationOrder)
            for (const block of blocks) block.defects.sort(byConfigurationOrder)
        }
        // Поиск архивного параметра использует исходное имя. Подменяем только готовую
        // подпись и имя владельца в пояснениях. Объекты снимка созданы при разборе Zod.
        const parsed = labels == null ? null : blockNames.safeParse(labels)
        if (parsed?.success) {
            for (const block of [...blocks, ...(config?.owners.values() ?? [])]) {
                const matches = parsed.data.filter(
                    (label) =>
                        label.originalName === block.name &&
                        (legacy
                            ? label.legacy === true
                            : !label.legacy && label.blockId === block.id),
                )
                if (matches.length === 1) block.name = matches[0]!.name
            }
        }
        return blocks
    }
    return {
        blockFor,
        defectAt,
        orderedBlocks,
        owners: config?.owners,
        fulcrums: config?.fulcrums,
        get incomplete() {
            return incomplete
        },
    }
}
