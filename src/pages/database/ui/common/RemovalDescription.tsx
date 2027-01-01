import type {AggregateEditorState} from '../../hooks/useAggregateEditor'
import {useRemovalPreview} from '../../hooks/useRemovalPreview'
import {schemeElements, schemePlacements} from '../../utils/aggregate-schemes'
import {defectFulcrumIds, independentStates} from '../../utils/defect-fulcrums'
import {removeBlock} from '../../utils/draft-remove-block'
import {removeItem} from '../../utils/draft-remove-item'
import {nestedItems} from '../../utils/nested-elements'
import {textValue} from '../../utils/utils'

/** Объясняет последствия удаления в текущем диалоге, не изменяя черновик. */
export function RemovalDescription({
    editor,
    id,
    collection,
}: {
    editor: AggregateEditorState
    id: string
    collection: 'blocks' | 'shafts' | 'fulcrums'
}) {
    const {draft, standardRevision} = editor
    const single = collection === 'fulcrums'
    const next =
        collection === 'blocks'
            ? removeBlock(draft, id, editor.original)
            : removeItem(draft, collection, id)
    const remainingPoints = new Set(next.fulcrums.map((row) => row.id))
    const points = schemeElements(draft, 'fulcrum').filter(
        (point) => !remainingPoints.has(point.id),
    )
    const remainingShafts = new Set(next.shafts.map((row) => row.id))
    const shafts =
        collection === 'blocks'
            ? schemeElements(draft, 'shaft').filter((row) => !remainingShafts.has(row.id))
            : []
    const removed = new Set(points.map((row) => row.id))
    const bearings = nestedItems(draft.bearings).length - nestedItems(next.bearings).length
    const supplements = nestedItems(draft.supplements).length - nestedItems(next.supplements).length
    const removedTransmissions = draft.transmissions.length - next.transmissions.length
    const savedTransmissions = new Set(draft.transmissions)
    const transmissions = next.transmissions.filter((row) => !savedTransmissions.has(row)).length
    const states = (unit: typeof draft) => [
        ...nestedItems(unit.possible_defects),
        ...independentStates(unit),
    ]
    const kept = new Set(states(next).map((row) => row.id))
    const current = states(draft)
    const deleted = current.filter((row) => !kept.has(row.id))
    const detached = current.filter(
        (row) => kept.has(row.id) && defectFulcrumIds(row).some((key) => removed.has(key)),
    ).length
    const marks = points.filter((point) => {
        const position = schemePlacements(point)
        return (
            ('functional' in position && position.functional) ||
            ('cinematic' in position && position.cinematic)
        )
    }).length
    const {checking, info, unavailable} = useRemovalPreview(editor, collection, id, next)
    return (
        <>
            {shafts.length > 0 && (
                <> Валы № {shafts.map((row) => textValue(row.number) || row.id).join(', ')}.</>
            )}
            {points.length > 0 && (
                <>
                    {' '}
                    {!single && (
                        <>
                            Опоры №{' '}
                            {points.map((point) => textValue(point.number) || point.id).join(', ')}
                            .{' '}
                        </>
                    )}
                    Подшипников к удалению — {bearings}.
                </>
            )}
            {supplements > 0 && <> Довесков к удалению — {supplements}.</>}
            {marks > 0 && <> Со схемы исчезнут метки опор ({marks}).</>}
            {removedTransmissions > 0 && <> Передач к удалению — {removedTransmissions}.</>}
            {transmissions > 0 && <> Передачи останутся без привязки к валам ({transmissions}).</>}
            {deleted.length > 0 && (
                <>
                    {' '}
                    Удалятся рабочие ДС этого блока ({deleted.length}) —{' '}
                    {deleted
                        .map((row) => textValue(row.name) || textValue(row.stateName) || row.id)
                        .join(', ')}
                    .
                </>
            )}
            {detached > 0 && (
                <> В остальных дефектах ({detached}) снимутся ссылки на удалённые опоры.</>
            )}
            {checking &&
                (standardRevision
                    ? ' Проверяем маршруты эталона…'
                    : ' Проверяем маршруты и историю…')}
            {unavailable && ' Не удалось подсчитать связанные записи.'}
            {info && (
                <>
                    {' '}
                    Функции маршрутов сохранятся. Измерительный маршрут —{' '}
                    {info.measureRouteItems ?? 'не проверен'}.{' '}
                    {standardRevision ? 'Расчётный' : 'Диагностический'} маршрут —{' '}
                    {info.diagnosisRouteItems ?? 'не проверен'}. {info.history}
                </>
            )}
        </>
    )
}
