import {
    diagnosticParameterTargets,
    userParameterContract,
    diagnosticParameterTypes,
    type CatalogItem,
} from '@/entities/catalog'

import {detailRecord} from '../utils/utils'
import {
    parameterSchemeGroups,
    type ParameterDraft,
    type ParameterEdit,
} from './diagnostic-parameter-draft'
import {defaultParameterFlags} from './diagnostic-parameter-flags'
import {
    directionOptions,
    frequencyOptions,
    scalarOptions,
    spectrumOptions,
    temperatureOptions,
    unitOptions,
} from './diagnostic-parameter-options'

/** Проверяет формат записи и возможность её сохранения через специальный метод API. */
export function isEditableParameter(item: CatalogItem, prefix: string, catalogEdit = false) {
    const details = detailRecord(item.details)
    if (catalogEdit && !item.deleted_at && /^[1-9]\d*$/.test(item.ciid ?? ''))
        return (
            String(details.sourceId) === item.ciid &&
            Number(details.schemaVersion) === 1 &&
            typeof details.sourceName === 'string'
        )
    return (
        !item.deleted_at &&
        !/^[1-9]\d*$/.test(item.ciid ?? '') &&
        item.ciid?.startsWith(prefix) === true &&
        detailRecord(item.details).contract === userParameterContract
    )
}

/** Проверяет поля текущей схемы перед отправкой в API. */
export function validateParameterDraft(draft: ParameterDraft, entry?: ParameterEdit) {
    const group = parameterSchemeGroups(draft.scheme, draft.scalar)
    const has = (options: {value: string}[], value: string) =>
        options.some((option) => option.value === value)
    if (!draft.name.trim() || draft.name !== draft.name.trim() || /[\r\n\t\v]/.test(draft.name))
        return 'Введите название без пробелов по краям и управляющих символов.'
    if (!has(diagnosticParameterTypes, draft.scheme)) return 'Выберите тип параметра.'
    if (!has(diagnosticParameterTargets, draft.target)) return 'Выберите целевой элемент.'
    if (!/^[0-5]$/.test(draft.model) || !/^[1-5]$/.test(draft.power))
        return 'Выберите модель и степень от 1 до 5.'
    if (
        group.spectrum &&
        (!has(frequencyOptions, draft.frequency) || !has(spectrumOptions, draft.spectrumType))
    )
        return 'Выберите тип спектра и частоты.'
    if ((group.spectrum || group.signal || group.scalarVibration) && !has(unitOptions, draft.units))
        return 'Выберите единицу измерения.'
    if (
        !(group.functional || group.tech) &&
        draft.directions.some((direction) => !has(directionOptions, direction))
    )
        return 'Выберите направления измерения.'
    if (group.tech && !draft.manualInput && !draft.channel.trim()) {
        // В поставке возможен ДП без сведений о режиме ввода и канале.
        const initial = entry?.mode === 'edit' ? detailRecord(entry.item.details) : {}
        if (
            String(detailRecord(initial.processor).scheme) !== '10' ||
            initial.techOutputMode != null ||
            initial.techChannelId != null
        )
            return 'Укажите идентификатор измерительного канала.'
    }
    if (group.scalar && !has(scalarOptions, draft.scalar))
        return 'Выберите вид скалярного параметра.'
    if (group.scalar && draft.scalar === '22' && !has(temperatureOptions, draft.temperatureUnit))
        return 'Выберите единицу температуры.'
    if (group.signal && !/^(?:[1-9]|[12]\d|3[0-2])$/.test(draft.averaging))
        return 'Укажите число усреднений от 1 до 32.'
    if (group.spectrum && draft.averageWide && !draft.gearFrequency.trim())
        return 'Введите выражение для центра диапазона определения среднего.'
    if (group.spectralZone && draft.halfZone && draft.right.trim() && Number(draft.right) <= 0)
        return 'Полуширина зоны интереса должна быть больше нуля.'
}

/** Собирает поля контракта v1 и сохраняет прежние уставки при редактировании скаляра. */
export function parameterSaveDetails(
    draft: ParameterDraft,
    entry: ParameterEdit,
    originalScheme: string,
) {
    const group = parameterSchemeGroups(draft.scheme, draft.scalar)
    const preserveHidden = entry.mode !== 'new' && draft.scheme === originalScheme
    const optional = (value: string) => (value.trim() ? value : null)
    const flags = {...defaultParameterFlags}
    if (group.spectrum) {
        const copy = <K extends keyof typeof flags>(key: K) => {
            flags[key] = draft[key]
        }
        for (const key of Object.keys(flags) as (keyof typeof flags)[]) copy(key)
    }
    if (!(group.functional || group.tech))
        flags.directions = ['Vert', 'Horz', 'Axial'].filter((direction) =>
            draft.directions.includes(direction),
        )
    if (group.signal || group.scalarVibration || (group.scalar && preserveHidden))
        flags.units = draft.units
    flags.temperatureUnit = group.scalar && draft.scalar === '22' ? draft.temperatureUnit : 'None'
    const manualInput = group.tech && draft.manualInput
    const storedScalarLimits =
        group.scalar && entry.mode === 'edit' && originalScheme === '11'
            ? detailRecord(detailRecord(entry.item.details).limits)
            : {}
    return {
        schemaVersion: 1,
        contract: userParameterContract,
        name: draft.name,
        processorScheme: Number(draft.scheme),
        targetEntryNumber: Number(draft.target),
        flags,
        limits: group.scalar
            ? {
                  highScript:
                      typeof storedScalarLimits.highScript === 'string'
                          ? storedScalarLimits.highScript
                          : null,
                  lowScript:
                      typeof storedScalarLimits.lowScript === 'string'
                          ? storedScalarLimits.lowScript
                          : null,
              }
            : {
                  highScript: optional(draft.high),
                  lowScript:
                      group.functional || group.tech || preserveHidden ? optional(draft.low) : null,
              },
        recursion: {
            subParametersScript:
                group.dependencies || preserveHidden ? optional(draft.subParameters) : null,
            mainParameterScript:
                draft.scheme === '8' || preserveHidden ? optional(draft.mainParameter) : null,
        },
        roi: {
            leftBoundScript:
                group.spectralZone || group.signal || preserveHidden ? optional(draft.left) : null,
            rightBoundScript:
                group.spectralZone || group.signal || preserveHidden ? optional(draft.right) : null,
        },
        model: Number(draft.model),
        polynomialPower: Number(draft.power),
        algorithm: group.functional || preserveHidden ? optional(draft.algorithm) : null,
        gearMeshFrequencyScript:
            group.spectrum || preserveHidden ? optional(draft.gearFrequency) : null,
        scalarParamType: group.scalar ? Number(draft.scalar) : null,
        signalAveragingCount: group.signal ? Number(draft.averaging) : null,
        channelId: group.tech && (!manualInput || preserveHidden) ? optional(draft.channel) : null,
        manualInput,
        techManualValue: null,
    }
}
