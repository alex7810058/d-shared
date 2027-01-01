import {canonicalBlock, schemeElements} from '@/entities/aggregate'
import {createUuid} from '@/shared/lib/uuid'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {assignmentGraphVersion} from '../api/assignment-cards'
import {withFulcrumSchemePlacement, withSchemeTexts} from './aggregate-schemes'
import {blockPictures} from './block-pictures'
import {defectFulcrumIds} from './defect-fulcrums'
import {appendItem} from './draft-add-item'
import {restoreFulcrumNumbers} from './fulcrum-numbering'
import {bearingFulcrumId, nestedItems} from './nested-elements'
import {itemBlock, referenceValue, type DraftItem} from './utils'

function ids(rows: DraftItem[], prefix: string) {
    return new Map(rows.map((row) => [row.id, prefix + createUuid()]))
}

function remap(row: DraftItem, key: string, alias: string, value: string | null) {
    return {[key]: value, ...(Object.hasOwn(row, alias) && {[alias]: value || null})}
}

function byNumber(rows: DraftItem[], sources: DraftItem[], id: string) {
    const original = sources.find((item) => item.id === id)
    return original && rows.find((row) => Number(row.number) === Number(original.number))?.id
}

function numbered(item: DraftItem, number: number, label: string) {
    return {
        number,
        ...(item.name === label + ' ' + String(item.number) && {name: label + ' ' + number}),
    }
}

function appendNested(
    target: AggregateDraft,
    key: 'supplements' | 'bearings' | 'possible_defects',
    items: DraftItem[],
) {
    if (!items.length) return
    const existing = target[key]
    if (existing != null && !Array.isArray(existing))
        throw Error('Не удалось прочитать состав агрегата.')
    target[key] = [...(existing ?? []), ...items]
}

/** Добавляет копию одного блока в черновик получателя и заменяет ссылки на его детали. */
export function copyBlock(
    original: AggregateDraft,
    blockId: string,
    target: AggregateDraft,
): AggregateDraft {
    const source = restoreFulcrumNumbers(original)
    const blocks = source.blocks.filter((row) => row.id === blockId && row.id !== '__fp__')
    if (blocks.length !== 1) throw Error('Исходный блок не найден.')
    const block = blocks[0]!
    const destination = restoreFulcrumNumbers(target)
    const added = appendItem(destination, 'blocks', '').blocks.at(-1)!
    const {id, blockNumber, first_shaft, first_fulcrum} = added
    const nextBlock = {
        ...canonicalBlock(block),
        id,
        blockNumber,
        first_shaft,
        first_fulcrum,
        diesBlockPicturesV1: blockPictures(source, block),
    }
    const owned = (row: DraftItem) =>
        row.id !== '__fp__' && referenceValue(row.block ?? row.blockId) === blockId
    const shafts = source.shafts.filter(owned)
    const transmissions = source.transmissions.filter(owned)
    const fulcrums = schemeElements(source, 'fulcrum').filter(
        (row) => itemBlock(source, row) === blockId,
    )
    const shaftIds = ids(shafts, 'sh-')
    const transmissionIds = ids(transmissions, 'tr-')
    const fulcrumIds = ids(fulcrums, 'fulcrum-')
    const owner = (row: DraftItem) => remap(row, 'block', 'blockId', id)
    // CBlock::setupShaftLinks ищет первый вал с прежним номером до перенумерации копии.
    const resolveShaft = (key: string) =>
        byNumber(destination.shafts, source.shafts, key) ?? shaftIds.get(key)
    const newShafts = shafts.map((s, index) => {
        const master = resolveShaft(referenceValue(s.drivingShaft ?? s.masterShaftId))
        const transmission =
            master && transmissionIds.get(referenceValue(s.transmission ?? s.transmissionId))
        const number = Number(first_shaft) + index
        return {
            ...s,
            id: shaftIds.get(s.id)!,
            ...owner(s),
            ...numbered(s, number, 'Вал'),
            number: String(number),
            ...remap(s, 'drivingShaft', 'masterShaftId', master ?? null),
            ...remap(s, 'transmission', 'transmissionId', transmission ?? null),
            // Обратные ссылки на ведомые валы собирает prepareDraft.
            ...(Array.isArray(s.slaveShaftIds) && {slaveShaftIds: []}),
        }
    })
    const newTransmissions = transmissions.map((t) => {
        const master = resolveShaft(referenceValue(t.master ?? t.masterShaftId))
        const slave = shaftIds.get(referenceValue(t.slave ?? t.slaveShaftId))
        return {
            ...t,
            id: transmissionIds.get(t.id)!,
            ...owner(t),
            ...remap(t, 'master', 'masterShaftId', master && slave ? master : ''),
            ...remap(t, 'slave', 'slaveShaftId', master && slave ? slave : ''),
        }
    })
    const newFulcrums: DraftItem[] = fulcrums.map((point, index) => ({
        ...point,
        id: fulcrumIds.get(point.id)!,
        ...owner(point),
        ...numbered(point, Number(first_fulcrum) + index, 'Опора'),
        ...remap(
            point,
            'shaft',
            'shaftId',
            shaftIds.get(referenceValue(point.shaft ?? point.shaftId)) ?? '',
        ),
    }))
    let next: AggregateDraft = {
        ...target,
        blocks: [...target.blocks, nextBlock],
        shafts: [...target.shafts, ...newShafts],
        transmissions: [...target.transmissions, ...newTransmissions],
        fulcrums: [...target.fulcrums, ...newFulcrums],
    }
    const texts = schemeElements(source, 'text')
        .filter(owned)
        .map((row) => ({...row, id: createUuid(), ...owner(row)}))
    if (texts.length) next = withSchemeTexts(next, [...schemeElements(target, 'text'), ...texts])
    for (const point of newFulcrums) {
        if (point.placement && typeof point.placement === 'object')
            next = withFulcrumSchemePlacement(next, point.id, point.placement)
    }
    appendNested(
        next,
        'supplements',
        nestedItems(source.supplements).flatMap((row) => {
            const shaft = shaftIds.get(referenceValue(row.shaft ?? row.shaftId))
            return shaft
                ? [
                      {
                          ...row,
                          id: createUuid(),
                          ...owner(row),
                          ...remap(row, 'shaft', 'shaftId', shaft),
                      },
                  ]
                : []
        }),
    )
    appendNested(
        next,
        'bearings',
        nestedItems(source.bearings).flatMap((row) => {
            const fulcrum = fulcrumIds.get(bearingFulcrumId(row))
            return fulcrum
                ? [{...row, id: createUuid(), ...remap(row, 'fulcrum', 'fulcrumId', fulcrum)}]
                : []
        }),
    )
    // В другом агрегате Legacy ищет опору назначения по её номеру, внутри агрегата — в копии блока.
    const linked = (key: string) =>
        source.id === target.id
            ? fulcrumIds.get(key)
            : (byNumber(destination.fulcrums, source.fulcrums, key) ?? fulcrumIds.get(key))
    const defects = nestedItems(source.possible_defects)
        .filter(owned)
        .map((row) => {
            const {
                nativeWorkingDsId: _ds,
                processorSourceId,
                processorSourceSha256: _version,
                ...card
            } = row
            return {
                ...card,
                id: createUuid(),
                ...owner(row),
                fulcrumIds: defectFulcrumIds(row).flatMap((key) => linked(key) ?? []),
                ...(processorSourceId ? {selectedProcessorSourceId: processorSourceId} : {}),
            }
        })
    if (defects.some((row) => row.selectedProcessorSourceId)) {
        const version = assignmentGraphVersion(source)
        const current = assignmentGraphVersion(target)
        if (!version || (current && current.toUpperCase() !== version.toUpperCase()))
            throw Error('Не удалось подтвердить версию правил диагностики.')
        next.graphSemanticSha256 = version
    }
    appendNested(next, 'possible_defects', defects)
    return structuredClone(next)
}
