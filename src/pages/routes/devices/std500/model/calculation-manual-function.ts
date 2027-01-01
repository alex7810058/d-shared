import type {EditorConfigFields} from '../../../model/editor-config'
import type {RouteTreeView} from '../../../model/tree-view'
import type {RouteItem} from '../../../model/types'
import type {
    CalculationManualPreview,
    CalculationManualRequest,
} from '../api/calculation-standard-function'

export type CalculationDirection = Extract<RouteTreeView['group'], {kind: 'direction'}>
export type CalculationManualFormFields = Pick<
    EditorConfigFields,
    | 'fulcrumNo'
    | 'direction'
    | 'deviceType'
    | 'inputKind'
    | 'mode'
    | 'units'
    | 'input'
    | 'frequencyBand'
    | 'upperFreq'
    | 'size'
    | 'filterFreq'
    | 'avgCount'
    | 'comment'
    | 'harmonicNo'
    | 'warnLimit'
    | 'alarmLimit'
>
export type CalculationManualPlan = {
    request: CalculationManualRequest
    preview: CalculationManualPreview
}

/** Параметры шаблона Legacy с адресом выбранного направления. */
export function initialCalculationManualFunction({
    fulcrumNo,
    direction,
}: CalculationDirection): CalculationManualFormFields {
    return {
        fulcrumNo,
        direction,
        deviceType: 'AudioCard',
        inputKind: 'Spectrum',
        mode: 'Ordinary',
        units: 'Accel',
        input: 'Lin',
        frequencyBand: 'High',
        upperFreq: 8000,
        size: 3200,
        filterFreq: 0,
        avgCount: 1,
        comment: '',
    }
}

/** Подставляет результат проверки в дерево до записи. */
export function previewManualCalculationItems(
    items: RouteItem[],
    plan: CalculationManualPlan | undefined,
) {
    if (!plan) return items
    const {duplicateItemId, diagnosisConfig} = plan.preview
    if (duplicateItemId !== null)
        return items.map((item) =>
            item.id === duplicateItemId ? {...item, measurementConfig: diagnosisConfig} : item,
        )
    return [
        ...items,
        {
            id: -1,
            sortOrder: items.length,
            enabled: true,
            tagAddr: null,
            raw: {},
            measurementConfig: diagnosisConfig,
        },
    ]
}
