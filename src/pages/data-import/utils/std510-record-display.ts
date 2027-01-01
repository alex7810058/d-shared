import type {Std510ImportReport} from '../api/std510-interactive-import'

type RecordItem = Std510ImportReport['records'][number]

const messages: Record<string, string> = {
    READY: 'Готова к сохранению',
    SKIPPED: 'Пропущена',
    DECISION_REQUIRED: 'Требует исправления',
    SAVED: 'Сохранена',
    ALREADY_SAVED: 'Уже сохранена',
    NO_MEASUREMENTS: 'Измерения отсутствуют',
    NO_DECODABLE_MEASUREMENTS: 'Нет распознанных измерений',
    MISSING_AGGREGATE: 'Агрегат не указан',
    UNKNOWN_AGGREGATE: 'Агрегат не найден',
    AMBIGUOUS_AGGREGATE: 'Найдено несколько агрегатов',
    INVALID_POINT: 'Недопустимый номер опоры',
    TARGET_AGGREGATE_UNAVAILABLE: 'Агрегат недоступен',
    TARGET_POINT_UNAVAILABLE: 'Опора недоступна',
    TARGET_DIRECTION_UNAVAILABLE: 'Направление недоступно',
    SOURCE_ALREADY_SAVED_AT_OTHER_ADDRESS: 'Источник уже сохранён с другим назначением',
    SOURCE_PAYLOAD_CONFLICT: 'Содержимое источника отличается от сохранённого',
    NEGATIVE_POINT: 'Недопустимый номер опоры в кадре',
    MALFORMED_REPLY: 'Повреждённый ответ прибора',
}

const directions: Record<number, {name: string; letter: string}> = {
    1: {name: 'Вертикальное', letter: 'в'},
    2: {name: 'Горизонтальное', letter: 'г'},
    4: {name: 'Осевое', letter: 'о'},
}

const measurementModes: Record<number, string> = {
    1: 'Прям.',
    2: 'Огиб.',
    26: 'Пик-фактор',
    29: 'Размах',
    36: 'СКЗ Абс.',
}

const measurementUnits: Record<number, string> = {
    1: 'Ускор(м/с²)',
    2: 'Скор(мм/с)',
    4: 'Прмщ(мкм)',
    6: 'Безразмерный',
}

const previewMeasurementModes: Record<number, string> = {
    ...measurementModes,
    1: 'Прямой',
    2: 'Огибающая',
    23: 'Частота',
    47: 'Размах 1fo',
}
const previewMeasurementUnits: Record<number, string> = {
    1: 'Ускорение (м/с²)',
    2: 'Скорость (мм/с)',
    4: 'Перемещение (мкм)',
    6: 'Доп. единицы',
    16: 'Частота, Гц',
}
const measurementTypes: Record<number, string> = {2: 'СИГНАЛ', 3: 'ПАРАМЕТР'}
const frequency = new Intl.NumberFormat('ru-RU', {useGrouping: false})
const unpackFilterFrequency = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
})

/** Возвращает название исходного направления измерения. */
export function getStd510DirectionName(code: number) {
    return directions[code]?.name ?? 'Не указано'
}

/** Составляет имя записи в формате Legacy из исходных реквизитов. */
export function getStd510RecordName({unitId, pointNo, directionCode}: RecordItem['source']) {
    const letter = directions[directionCode]?.letter
    if (!unitId?.trim() || pointNo <= 0 || !letter) return 'Имя не определено'
    return `${String(pointNo).padStart(2, '0')}${letter}${unitId}`
}

/** Возвращает краткое описание текущей записи для шага распаковки. */
export function describeStd510Measurement(record: RecordItem) {
    const signal = record.functionTypeCode === 2
    return [
        signal ? measurementTypes[2] : measurementTypes[3],
        signal && record.upperFrequencyHz != null ? `${record.upperFrequencyHz} Гц` : '',
        measurementModes[record.measurementModeCode],
        measurementUnits[record.unitsCode],
        record.measurementModeCode === 2 && record.filterFrequencyHz != null
            ? `${unpackFilterFrequency.format(record.filterFrequencyHz)} Гц`
            : '',
    ]
        .filter(Boolean)
        .join(' · ')
}

/** Собирает предупреждения о записи и её назначении без повторов. */
export function describeStd510RecordIssues(record: RecordItem) {
    return [...new Set([record.reason, record.targetIssue, record.conflict])]
        .flatMap((code) => (code ? [messages[code] ?? code] : []))
        .join(' · ')
}

/** Формирует поля карточки принятой записи из доступных данных отчёта. */
export function getStd510RecordDetails(record: RecordItem) {
    const {source, proposedTarget, upperFrequencyHz, filterFrequencyHz, sampleCount} = record
    const fields: [string, string | number][] = [
        ['Исходный агрегат', source.unitId?.trim() ? source.unitId : 'Не указан'],
        ['Опора', source.pointNo > 0 ? source.pointNo : 'Не указана'],
        ['Направление', getStd510DirectionName(source.directionCode)],
        ['Тип измерения', measurementTypes[record.functionTypeCode] ?? 'Не распознан'],
        ['Режим', previewMeasurementModes[record.measurementModeCode] ?? 'Не распознан'],
        ['Единицы', previewMeasurementUnits[record.unitsCode] ?? 'Не распознаны'],
    ]
    if (upperFrequencyHz != null)
        fields.push(['Верхняя частота', `${frequency.format(upperFrequencyHz)} Гц`])
    if (filterFrequencyHz != null)
        fields.push(['Частота фильтра', `${frequency.format(filterFrequencyHz)} Гц`])
    if (sampleCount != null) fields.push(['Число отсчётов', sampleCount])

    fields.push(['Результат', messages[record.status] ?? record.status])
    const issues = describeStd510RecordIssues(record)
    if (issues) fields.push(['Предупреждения', issues])
    if (proposedTarget)
        fields.push([
            'Назначение',
            `${proposedTarget.unitId}, опора ${proposedTarget.pointNo}, ${getStd510DirectionName(proposedTarget.directionCode)}`,
        ])
    return fields
}
