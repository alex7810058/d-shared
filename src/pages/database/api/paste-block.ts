import {z} from 'zod'

import {copyBlock} from '../utils/copy-block'
import {prepareDraft} from '../utils/draft-validation'
import {aggregateDraftApi} from './aggregate-draft-api'
import {AggregateReloadRequiredError} from './save-errors'

export type BlockSource = {unitId: number; blockId: string}

async function read(id: number, forBlockCopy = false) {
    return aggregateDraftApi.parse(await aggregateDraftApi.read(id, forBlockCopy), id)
}

/** Перечитывает источник, добавляет блок в указанный агрегат и проверяет его наличие после записи. */
export async function pasteBlock(source: BlockSource, targetId: number, isCurrent: () => boolean) {
    if (!isCurrent()) throw Error('Сессия завершена.')
    const original = await read(source.unitId, true)
    if (!isCurrent()) throw Error('Сессия завершена.')
    const version = z
        .string()
        .regex(/^[0-9a-f]{64}$/)
        .safeParse(original.blockCopySnapshot)
    if (!version.success)
        throw Error('Не удалось получить версию исходного агрегата для копирования блока.')
    const target = source.unitId === targetId ? original : await read(targetId)
    const draft = prepareDraft(target, copyBlock(original, source.blockId, target))
    if (!isCurrent()) throw Error('Сессия завершена.')
    const targetBlockId = draft.blocks.at(-1)!.id
    const rows = await aggregateDraftApi.save(
        target,
        draft,
        {
            sourceUnitId: source.unitId,
            sourceBlockId: source.blockId,
            targetBlockId,
            expectedSourceSnapshot: version.data,
        },
        isCurrent,
    )
    const saved = aggregateDraftApi.parse(rows, targetId)
    if (!saved.blocks.some((item) => item.id === targetBlockId))
        throw new AggregateReloadRequiredError(
            'Не удалось подтвердить вставку блока. Проверьте конфигурацию агрегата.',
        )
    return rows
}
