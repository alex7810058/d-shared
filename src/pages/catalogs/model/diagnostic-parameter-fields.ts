import {
    diagnosticParameterTargets,
    diagnosticParameterTypes,
    type CatalogItem,
} from '@/entities/catalog'

import {detailRecord, detailText} from '../utils/utils'
import {
    parameterSchemeGroups,
    readParameterDraft,
    type ParameterDraft,
} from './diagnostic-parameter-draft'
import {
    directionOptions,
    frequencyOptions,
    modelOptions,
    processingOptions,
    scalarOptions,
    spectrumOptions,
    temperatureOptions,
    unitOptions,
} from './diagnostic-parameter-options'

type KeysOf<Value> = {
    [Key in keyof ParameterDraft]: ParameterDraft[Key] extends Value ? Key : never
}[keyof ParameterDraft]

type Options = {value: string; label: string}[]
const parameterTypeOptions = diagnosticParameterTypes.map(({value, displayLabel}) => ({
    value,
    label: displayLabel,
}))
export type ParameterZoneField = {
    kind: 'zone-expression'
    key: 'left' | 'right'
    unitKey: 'leftUseFrequency' | 'rightUseFrequency'
    label: string
}

type ParameterField =
    | ParameterZoneField
    | {kind: 'input' | 'expression'; key: KeysOf<string>; label: string}
    | {kind: 'select'; key: KeysOf<string>; label: string; options: Options}
    | {kind: 'check'; key: KeysOf<boolean>; label: string}
    | {kind: 'directions'; key: 'directions'; label: string}

export type ParameterSectionKey =
    | 'general'
    | 'spectrum'
    | 'zone'
    | 'inputs'
    | 'limits'
    | 'algorithm'
type ParameterSection = {
    key: ParameterSectionKey
    title: string
    description?: string
    fields: ParameterField[]
}

const formulaFields = ['left', 'right', 'high', 'low', 'gearFrequency', 'algorithm'] as const
export type ParameterFormulaField = (typeof formulaFields)[number]

/** Определяет поле формулы, в том числе центр диапазона рядом с флажком обработки. */
export function parameterFormulaField(key: keyof ParameterDraft) {
    return key === 'averageWide' ? 'gearFrequency' : formulaFields.find((field) => field === key)
}

const input = (key: KeysOf<string>, label: string): ParameterField => ({kind: 'input', key, label})
const expression = (key: KeysOf<string>, label: string): ParameterField => ({
    kind: 'expression',
    key,
    label,
})
const select = (key: KeysOf<string>, label: string, options: Options): ParameterField => ({
    kind: 'select',
    key,
    label,
    options,
})
const check = (key: KeysOf<boolean>, label: string): ParameterField => ({kind: 'check', key, label})
const directions: ParameterField = {kind: 'directions', key: 'directions', label: 'Направления'}
const units = select('units', 'Единица измерения', unitOptions)
const processing = (Object.keys(processingOptions) as (keyof typeof processingOptions)[]).map(
    (key) => check(key, processingOptions[key]),
)
const zoneMode = check('halfZone', 'Задавать центр и полуширину')
const powerOptions = [1, 2, 3, 4, 5].map((n) => ({value: String(n), label: String(n)}))

/** Определяет состав полей по типу расчёта и текущему режиму ввода. */
export function parameterSections(
    d: Pick<ParameterDraft, 'scheme'> &
        Partial<Pick<ParameterDraft, 'halfZone' | 'manualInput' | 'scalar'>>,
    viewing = false,
): ParameterSection[] {
    const group = parameterSchemeGroups(d.scheme, d.scalar)
    const hasProcessing =
        group.spectrum && diagnosticParameterTypes.some(({value}) => value === d.scheme)
    const leftLabel = group.signal
        ? 'Начало участка сигнала, % цикла'
        : d.halfZone
          ? 'Центр зоны интереса'
          : 'Левая граница'
    const rightLabel = group.signal
        ? 'Конец участка сигнала, % цикла'
        : d.halfZone
          ? 'Полуширина зоны интереса'
          : 'Правая граница'
    const zoneFields: ParameterField[] = group.spectralZone
        ? [
              zoneMode,
              {kind: 'zone-expression', key: 'left', unitKey: 'leftUseFrequency', label: leftLabel},
              {
                  kind: 'zone-expression',
                  key: 'right',
                  unitKey: 'rightUseFrequency',
                  label: rightLabel,
              },
          ]
        : group.signal || viewing
          ? [expression('left', leftLabel), expression('right', rightLabel)]
          : []
    const sections: ParameterSection[] = [
        {
            key: 'general',
            title: 'Общие',
            fields: [
                input('name', 'Название'),
                select('target', 'Целевой элемент', diagnosticParameterTargets),
                select('scheme', 'Тип параметра', parameterTypeOptions),
                ...(group.signal || group.scalarVibration ? [units] : []),
                ...(!group.spectrum && (group.signal || group.scalar || viewing)
                    ? [directions]
                    : []),
            ],
        },
        {
            key: 'spectrum',
            title: 'Выбор спектральных данных',
            fields: group.spectrum
                ? [
                      select('spectrumType', 'Тип спектра', spectrumOptions),
                      select('frequency', 'Частоты', frequencyOptions),
                      units,
                      directions,
                  ]
                : [],
        },
        {
            key: 'zone',
            title: group.signal ? 'Выбор сигналов' : 'Задание границ зоны интереса',
            fields: [
                ...zoneFields,
                ...(group.signal || viewing ? [input('averaging', 'Число усреднений')] : []),
            ],
        },
        {
            key: 'inputs',
            title: group.dependencies ? 'Задание зависимых параметров' : 'Входные данные',
            fields: [
                ...(group.dependencies || viewing
                    ? [expression('subParameters', 'Набор параметров')]
                    : []),
                ...(d.scheme === '8' || viewing
                    ? [expression('mainParameter', 'Основной параметр')]
                    : []),
                ...(group.scalar
                    ? [select('scalar', 'Вид скалярного параметра', scalarOptions)]
                    : []),
                ...(group.scalar && d.scalar === '22'
                    ? [select('temperatureUnit', 'Единица температуры', temperatureOptions)]
                    : []),
                ...(group.tech ? [check('manualInput', 'Ручной ввод')] : []),
                ...(group.tech && (!d.manualInput || viewing)
                    ? [input('channel', 'Идентификатор измерительного канала')]
                    : []),
            ],
        },
        {
            key: 'limits',
            title: 'Задание уставки и особенности обработки',
            description: group.scalar
                ? 'Верхняя и нижняя уставки задаются при формировании измерительного маршрута'
                : undefined,
            fields: [
                ...(!group.scalar ? [expression('high', 'Верхняя уставка')] : []),
                ...(!group.scalar && (group.functional || group.tech || viewing)
                    ? [expression('low', 'Нижняя уставка')]
                    : []),
                select('model', 'Модель', modelOptions),
                select('power', 'Максимальная степень', powerOptions),
                ...(hasProcessing ? processing : []),
                ...(viewing
                    ? [expression('gearFrequency', 'Центр диапазона определения среднего')]
                    : []),
            ],
        },
        {
            key: 'algorithm',
            title: 'Задание выражения для вычисления',
            fields: group.functional || viewing ? [expression('algorithm', 'Формула расчёта')] : [],
        },
    ]
    return sections.filter(({fields}) => fields.length > 0)
}

/** Возвращает подпись единицы выражения границы, центра или полуширины зоны. */
export function zoneUnitLabel(useFrequency: boolean) {
    return useFrequency ? 'Гц' : 'канал'
}

/** Группирует сохранённые свойства и состояния флажков обработки. */
export function savedParameterSections(item: CatalogItem, catalog: CatalogItem[]) {
    const d = readParameterDraft(item, catalog)
    return parameterSections(d, true).flatMap(({key, title, description, fields}) => {
        const checks =
            key === 'limits'
                ? fields.flatMap((field) => {
                      if (field.kind !== 'check') return []
                      const checked = d[field.key]
                      return typeof checked === 'boolean' ? [{label: field.label, checked}] : []
                  })
                : []
        const values = fields.flatMap((field): [string, unknown][] => {
            if (field.key === 'name') return []
            if (field.kind === 'check') {
                const value = d[field.key]
                if (value === undefined) return []
                if (field.key === 'manualInput') return [[field.label, value ? 'Да' : 'Из архива']]
                if (field.key === 'halfZone')
                    return [['Задание зоны', value ? 'Центр и полуширина' : 'Границы']]
                return []
            }
            if (field.kind === 'directions')
                return [
                    [
                        field.label,
                        d.directions?.map((value) => labelFor(directionOptions, value)).join(', '),
                    ],
                ]
            const value = d[field.key]
            if (field.kind === 'zone-expression') {
                const useFrequency = d[field.unitKey]
                if (value && useFrequency !== undefined)
                    return [[field.label, value + ' ' + zoneUnitLabel(useFrequency)]]
            }
            return [[field.label, field.kind === 'select' ? labelFor(field.options, value) : value]]
        })
        if (key === 'general') values.unshift(['Название', item.name])
        if (key === 'inputs')
            values.push(['Ручное значение', detailRecord(item.details).techManualValue])
        const savedFields = values
            .map(([label, value]) => [label, detailText(value)] as const)
            .filter(([, value]) => value !== '')
        return savedFields.length || checks.length || description
            ? [{key, title, description, fields: savedFields, checks}]
            : []
    })
}

function labelFor(options: Options, value: string | undefined) {
    return options.find((option) => option.value === value)?.label ?? value
}
