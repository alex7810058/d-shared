import type {RouteConversionPlan} from '../api/route-conversion-repository'
import type {JsonObject, MeasureRoute} from '../model/types'
import {display, functionTreeLabel, unwrap} from '../utils/utils'

const labels: Record<string, string> = {
    inputKind: 'Тип измерения',
    mode: 'Режим',
    units: 'Единицы',
    scale: 'Шкала',
    input: 'Вход датчика',
    upperFreq: 'Верхняя частота',
    filterFreq: 'Частота фильтра',
    size: 'Длина реализации',
    avgCount: 'Усреднения',
    deviceType: 'Тип прибора',
    synchronization: 'Синхронизация',
    signalValueType: 'Вычисляемое значение',
    sortOrder: 'Порядок',
    deviceId: 'Привязка к прибору',
    devicePath: 'Адрес в приборе',
    'measurementConfig.wrapper': 'Вариант конфигурации',
    legacyDeviceTypeField: 'Прибор Legacy',
    legacyModeField: 'Режим Legacy',
    legacyInputField: 'Вход Legacy',
    legacyScaleField: 'Шкала Legacy',
    legacySynchronizedField: 'Синхронизация Legacy',
    legacyComment: 'Служебное обозначение',
    warnLimit: 'Предупредительная уставка',
    alarmLimit: 'Аварийная уставка',
    comment: 'Комментарий',
    frequencyComment: 'Комментарий частоты',
    std3300Parameters: 'Приборные параметры СТД-3300',
    std3300Scalar: 'Скаляр СТД-3300',
}

function value(item: JsonObject | undefined, field: string) {
    if (!item) return '—'
    const config = item.measurementConfig
    const body =
        config && typeof config === 'object' && !Array.isArray(config) ? unwrap(config) : null
    const raw =
        field === 'measurementConfig.wrapper' ? body?.kind : (item[field] ?? body?.body[field])
    if (raw !== null && typeof raw === 'object') return 'Приборные данные'
    return display(raw)
}

/** Показывает состав исключений, изменённые параметры и предупреждения предпросмотра. */
export function RouteConversionDetails({
    route,
    plan,
}: {
    route: MeasureRoute
    plan: RouteConversionPlan
}) {
    const planned = plan.plannedMeasureRoute.items
    const nextItems = Array.isArray(planned)
        ? planned.filter(
              (item): item is JsonObject =>
                  !!item && typeof item === 'object' && !Array.isArray(item),
          )
        : []
    return (
        <div className="max-h-80 space-y-3 overflow-y-auto text-sm">
            {!!plan.removedItemIds.length && (
                <div>
                    <p className="font-medium">Будут исключены функции</p>
                    <ul className="list-disc pl-5">
                        {plan.removedItemIds.map((id) => {
                            const item = route.items.find((row) => row.id === id)
                            return (
                                <li key={id}>
                                    {item ? functionTreeLabel(item) : 'Функция'} · №{id}
                                </li>
                            )
                        })}
                    </ul>
                </div>
            )}
            {plan.changedItems.map(({id, changedFields}) => {
                const before = route.items.find((row) => row.id === id)
                const after = nextItems.find((row) => row.id === id)
                return (
                    <div key={id}>
                        <p className="font-medium">
                            {before ? functionTreeLabel(before) : 'Функция'} · №{id}
                        </p>
                        <dl className="space-y-1">
                            {changedFields.map((field) => (
                                <div key={field} className="grid grid-cols-2 gap-3">
                                    <dt>{labels[field] ?? field}</dt>
                                    <dd>
                                        {value(before?.raw, field)} → {value(after, field)}
                                    </dd>
                                </div>
                            ))}
                        </dl>
                    </div>
                )
            })}
            {!!plan.removedHeaderFields.length && (
                <p>
                    Будут удалены настройки заголовка —{' '}
                    {plan.removedHeaderFields
                        .map((field) => (field === 'std3300Editor' ? 'настройки СТД-3300' : field))
                        .join(', ')}
                    .
                </p>
            )}
            {plan.warnings.map((warning, index) => (
                <p key={index}>{warning}</p>
            ))}
        </div>
    )
}
