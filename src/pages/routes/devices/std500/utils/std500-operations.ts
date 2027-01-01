import type {EditorMutation} from '../../../model/editor-mutation'
import type {MeasureRoute} from '../../../model/types'
import {unwrap} from '../../../utils/utils'

/** Готовит замену состава и перечень опор, для которых нужно подтверждение. */
export function buildStd500WorkingBasePlan(source: MeasureRoute, numbers: number[]) {
    if (
        source.items.some((item) => {
            const body = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
            return (
                body.deviceType !== 'STD500' ||
                (body.legacyDeviceTypeField != null && Number(body.legacyDeviceTypeField) !== 21) ||
                (body.mode !== 'Ordinary' && body.mode !== 'Rounded')
            )
        })
    )
        throw new Error(
            'Сохранение исходного состава пока недоступно на сервере. Выберите маршрут СТД-500 с обычным сигналом или огибающей.',
        )
    if (!numbers.length) throw new Error('Не удалось получить номера опор агрегата.')
    const max = Math.max(...numbers)
    const outside = [
        ...new Set(
            source.items
                .map((item) =>
                    Number(
                        (unwrap(item.measurementConfig)?.body ?? item.measurementConfig).fulcrumNo,
                    ),
                )
                .filter((no) => no > max),
        ),
    ].sort((a, b) => a - b)
    const mutation: EditorMutation = {
        action: 'working-base-replace',
        sourceUid: source.uid,
        sourceMeasureRouteId: source.id,
        fulcrumNumbers: numbers,
    }
    return {mutation, count: source.items.length, outside}
}
