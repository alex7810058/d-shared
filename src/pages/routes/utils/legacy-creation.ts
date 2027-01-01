import {manualRouteDevices} from '../model/creation'
import type {
    LegacyCreationContext,
    LegacyCreationDecision,
    LegacyCreationDevice,
    LegacyCreationInput,
} from '../model/legacy-creation'
import {creationTemplate} from './creation-template'
import {analyzerRouteFamily, routeFamilyLabel} from './route-legacy-actions'

const directions = ['Horz', 'Vert', 'Axial'] as const

function blocked(code: string, reason: string): LegacyCreationDecision {
    return {context: null, reason, code}
}

/** Проверяет исходные данные для генерации либо для ручного создания выбранного вида. */
export function deriveLegacyCreationContext(input: LegacyCreationInput): LegacyCreationDecision {
    const {uid, aggregate, analyzer, models, types, typeId} = input
    if (!analyzer)
        return blocked('no-analyzer', 'Сначала выберите анализатор в разделе «Приём данных».')

    const families = new Set(
        [analyzer.family, analyzer.deviceType, analyzer.model]
            .map((value) => analyzerRouteFamily(value ?? undefined))
            .filter((value) => value !== null),
    )
    if (families.size > 1)
        return blocked(
            'conflicting-analyzer',
            'Сведения о модели выбранного анализатора противоречат друг другу.',
        )
    const family = [...families][0]
    if (!family)
        return blocked(
            'unsupported-analyzer',
            'Создание для выбранного анализатора не поддерживается.',
        )
    let device: LegacyCreationDevice
    if (family === 'STD500' || family === 'STD3300') {
        if (!Number.isSafeInteger(analyzer.modelId) || analyzer.modelId! < 0)
            return blocked('missing-model', 'Не удалось определить модель выбранного анализатора.')
        const matchingModels = models.filter((row) => row.id === analyzer.modelId)
        if (matchingModels.length !== 1)
            return blocked(
                'missing-model',
                'Не удалось однозначно найти модель выбранного анализатора в справочнике.',
            )
        if (matchingModels[0]!.family !== family)
            return blocked(
                'conflicting-model',
                'Модель выбранного анализатора не соответствует справочнику.',
            )
        device = {family, modelId: matchingModels[0]!.id}
    } else {
        const {code: deviceTypeCode} = manualRouteDevices[family]
        if (analyzer.deviceTypeCode !== deviceTypeCode)
            return blocked(
                'missing-device-type',
                `Для создания маршрута ${routeFamilyLabel(family)} выберите тип прибора в разделе «Приём данных».`,
            )
        device = {family, deviceTypeCode}
    }

    const matchingTypes = types.filter((row) =>
        typeId == null ? creationTemplate(row.name) === 'standard' : row.id === typeId,
    )
    const type = matchingTypes.length === 1 ? matchingTypes[0] : undefined
    const template = type && creationTemplate(type.name)
    if (!type || !template)
        return blocked('missing-type', 'Не удалось определить вид маршрута. Обновите список видов.')

    if (!Number.isSafeInteger(uid) || uid <= 0 || aggregate.uid !== uid || !aggregate.name.trim())
        return blocked('invalid-aggregate', 'Не удалось подтвердить данные выбранного агрегата.')
    const numbers = aggregate.fulcrumNumbers
    if (
        numbers.some((number) => !Number.isSafeInteger(number) || number < 1) ||
        new Set(numbers).size !== numbers.length
    )
        return blocked(
            'invalid-fulcrums',
            'В конфигурации агрегата некорректные или повторяющиеся номера опор.',
        )
    const fulcrumNumbers = numbers.filter((number) => number <= 1000).toSorted((a, b) => a - b)
    const context: LegacyCreationContext = {
        ...device,
        uid,
        analyzerId: analyzer.id,
        routeTypeId: type.id,
        template,
        name: aggregate.name,
        fulcrumNumbers,
        groups: fulcrumNumbers.flatMap((fulcrumNo) =>
            directions.map((direction) => ({fulcrumNo, direction})),
        ),
    }
    if (!fulcrumNumbers.length)
        return {
            context,
            code: 'no-fulcrums',
            reason: 'В конфигурации агрегата нет реальных опор для стандартного маршрута.',
        }
    return {context, reason: '', code: null}
}
