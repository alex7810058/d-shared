import {z} from 'zod'

import {canonicalBearings, canonicalBlock} from '@/entities/aggregate'
import {etalonApi, parseEtalonNodeId, type EtalonCard} from '@/entities/etalon'
import {ApiResponseError} from '@/shared/api'

import {sameConfiguration} from '../utils/configuration'
import {fulcrumRenumber} from '../utils/renumber-fulcrums'
import {aggregateDraftApi, type AggregateDraft, prepareAssignments} from './aggregate-draft-api'
import {assignmentCards, assignmentGraphVersion, transferredAssignments} from './assignment-cards'
import {verifyCatalogSelection} from './catalog-readback'
import {verifyFulcrumRenumber} from './fulcrum-renumber'
import {firstDraftMaster} from './master-shaft'
import {
    AggregateConflictError,
    AggregateReloadRequiredError,
    assignmentRefusal,
    isAggregateSessionError,
    reusedFulcrumNumber,
} from './save-errors'
import {shaftRemoval} from './shaft-removal'
import {verifyShaftRemoval} from './shaft-removal-readback'
import {expectedStandardDraft, refreshStandardVersions} from './standard-versions'

const collections = [
    'blocks',
    'shafts',
    'fulcrums',
    'bearings',
    'transmissions',
    'supplements',
] as const
const items = z.array(z.looseObject({id: z.string().min(1)}))
type Images = EtalonCard['snapshot']['images']
type Patch = Parameters<typeof etalonApi.save>[0]
export type StandardEditor = {nodeId: string; details: EtalonCard; images: Images}

/** Восстанавливает служебную запись схем в общем черновике, не перенося внутреннюю модель ДС. */
export function fromStandard(card: EtalonCard): AggregateDraft {
    const {configuration, properties, markup, defects} = card.snapshot
    const shafts = markup ? [...configuration.shafts, markup] : configuration.shafts
    const draft = aggregateDraftApi.parse(
        [
            {
                ...configuration,
                id: card.etalonId,
                name: properties.name ?? '',
                unitid: properties.unitid ?? '',
                deleted_at: null,
                shafts,
                possible_defects: transferredAssignments(
                    items.parse(defects),
                    card.assignmentVersionChanges,
                ),
                dies_editable_diagnostic_states: card.snapshot.diesEditableDiagnosticStatesV1,
                supplements: items.parse(configuration.supplements),
                bearings: items.parse(configuration.bearings),
            },
        ],
        card.etalonId,
    )
    for (const block of draft.blocks) {
        for (const field of collections) {
            const value = block[field]
            if (value != null && (!Array.isArray(value) || value.length))
                throw Error(
                    'Неподдерживаемые вложенные элементы блока. Данные сохранены без изменений.',
                )
        }
    }
    return draft
}

/** При перенумерации следит за выбранным валом по его ID, как при записи рабочего агрегата. */
export function standardMasterNumber(
    before: AggregateDraft,
    draft: AggregateDraft,
    selected: unknown,
) {
    const first = firstDraftMaster(before.shafts, draft.shafts)
    if (first !== undefined) return first
    if (typeof selected !== 'number') return null
    const previous = before.shafts.find(
        (row) => row.id !== '__fp__' && Number(row.number) === selected,
    )
    if (!previous) return selected
    const target =
        draft.shafts.find((row) => row.id === previous.id) ??
        draft.shafts.find((row) => row.id !== '__fp__')
    return target ? Number(target.number) : null
}

/** Передаёт только изменённые части R13 с ревизией открытия и версией правил при записи ДС. */
export function toStandard(original: EtalonCard, draft: AggregateDraft, images: Images): Patch {
    const before = fromStandard(original)
    if (before.id !== draft.id) throw Error('Черновик относится к другому эталону.')
    const patch: Patch = {etalonId: original.etalonId, expectedRevision: original.revision}
    for (const field of collections) {
        const value =
            field === 'bearings'
                ? canonicalBearings(draft.bearings)
                : field === 'blocks'
                  ? draft.blocks.map(canonicalBlock)
                  : draft[field]
        if (sameConfiguration(value, before[field])) continue
        if (!Array.isArray(value)) throw Error('Не удалось прочитать состав эталона.')
        patch.configuration ??= {}
        patch.configuration[field] = value
    }
    const renumber = fulcrumRenumber(before, draft)
    if (renumber) patch.fulcrumRenumber = renumber
    const removed = shaftRemoval(before, draft)
    if (removed?.blockIds) {
        const {blockIds, shaftIds, fulcrumIds} = removed
        patch.shaftRemoval = {blockIds, shaftIds, fulcrumIds}
    }
    const selected = original.snapshot.properties.masterShaftNo
    const masterShaftNo = standardMasterNumber(before, draft, selected)
    if ((selected ?? null) !== masterShaftNo) patch.properties = {masterShaftNo}
    if (before.name !== draft.name) patch.properties = {...patch.properties, name: draft.name}
    for (const kind of ['functional', 'cinematic'] as const)
        if (images[kind] !== original.snapshot.images[kind]) {
            patch.images = {...patch.images, [kind]: images[kind]}
        }
    const cards = assignmentCards(draft.possible_defects)
    if (!sameConfiguration(cards, before.possible_defects)) {
        patch.defects = prepareAssignments(before.possible_defects, cards)
        const version = assignmentGraphVersion(before) ?? assignmentGraphVersion(draft)
        if (version) patch.expectedGraphSha256 = version
    }
    return patch
}

/** Загружает конфигурацию и обе схемы по одному ключу R13. */
export async function loadStandardDraft(nodeId: string) {
    const details = await etalonApi.get(parseEtalonNodeId(nodeId))
    return {draft: fromStandard(details), details, images: details.snapshot.images}
}

/** Сверяет принятую сервером конфигурацию с независимым чтением той же ревизии. */
export async function saveStandardDraft(
    nodeId: string,
    original: EtalonCard,
    draft: AggregateDraft,
    images: Images,
) {
    if (parseEtalonNodeId(nodeId) !== original.etalonId) throw Error('Изменился выбранный эталон.')
    const data = toStandard(original, draft, images)
    if (
        data.defects &&
        data.expectedGraphSha256 &&
        assignmentGraphVersion(fromStandard(original))
    ) {
        const {refresh, version} = await refreshStandardVersions(original)
        if (version) {
            data.defects = items.parse(data.defects).map(refresh)
            data.expectedGraphSha256 = version
        }
    }
    let accepted: EtalonCard | undefined
    try {
        accepted = await etalonApi.save(data)
        const saved = await loadStandardDraft(nodeId)
        if (
            saved.details.revision !== accepted.revision ||
            !sameConfiguration(saved.details.snapshot, accepted.snapshot)
        )
            throw Error('Ревизия или состав эталона изменились после записи.')
        const before = fromStandard(original)
        const expectedDraft = expectedStandardDraft(draft, accepted)
        if (data.fulcrumRenumber) verifyFulcrumRenumber(expectedDraft, saved.draft)
        if (verifyShaftRemoval(before, expectedDraft, saved.draft)) {
            const expected = standardMasterNumber(
                before,
                draft,
                original.snapshot.properties.masterShaftNo,
            )
            if ((saved.details.snapshot.properties.masterShaftNo ?? null) !== expected)
                throw Error('После удаления не подтверждён задающий вал эталона.')
        }
        verifyCatalogSelection(
            {
                bearings: data.configuration?.bearings,
                defects: data.defects,
                expectedGraphSha256: data.expectedGraphSha256,
            },
            saved.draft,
        )
        return saved
    } catch (error) {
        if (isAggregateSessionError(error)) throw error
        if (!accepted && error instanceof Error) {
            if (error.message.includes('ETALON_REVISION_CONFLICT'))
                throw new AggregateConflictError('Эталон изменился в другом окне.', {cause: error})
            const blocked = 'ETALON_FULCRUM_REMOVAL_BLOCKED:'
            if (
                error.message === 'SHAFT_REMOVAL_NUMBER_REUSED' ||
                error.message === blocked + ' Номер удаляемой опоры занят другой опорой.'
            )
                throw Error(reusedFulcrumNumber, {cause: error})
            if (error.message.startsWith(blocked))
                throw Error(error.message.slice(blocked.length).trim(), {cause: error})
            const refusal = assignmentRefusal(error, draft)
            if (refusal instanceof AggregateConflictError) throw refusal
            if (refusal) throw Error(refusal, {cause: error})
            if (error instanceof ApiResponseError)
                throw Error('Сервер отклонил запись эталона. Правки остались в редакторе.', {
                    cause: error,
                })
        }
        throw new AggregateReloadRequiredError(
            'Не удалось подтвердить запись эталона. Правки остались в редакторе. Нажмите «Отмена», чтобы загрузить сохранённые данные.',
            {cause: error},
        )
    }
}
