import type {AcousticPeriod, AcousticRecord} from '../model/spectra'

const dateFormatter = new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'medium',
})
// В датах акустики суффикс Z кодирует календарное время замера для передачи через API.
const acousticDateFormatter = new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: 'UTC',
})

/** Форматирует дату для списка, сохраняя различимые доли секунды. */
export function formatMeasurementDate(date: string, formatter = dateFormatter) {
    const formatted = formatter.format(new Date(date)).replace(',', '')
    const fraction = date.slice(20, -1).replace(/0+$/, '')
    return fraction ? `${formatted}.${fraction}` : formatted
}

export type SpectraSelection = {keys: string[]; anchor: string | null; active: string | null}
export type SelectionAction = 'single' | 'toggle' | 'range' | 'extend'

export function restrictSpectraSelection(
    state: SpectraSelection,
    visible: string[],
): SpectraSelection {
    const keys = new Set(visible)
    return {
        keys: state.keys.filter((key) => keys.has(key)),
        anchor: state.anchor !== null && keys.has(state.anchor) ? state.anchor : null,
        active: state.active !== null && keys.has(state.active) ? state.active : null,
    }
}

export function selectSpectraRange(
    current: SpectraSelection,
    visible: string[],
    key: string,
    action: SelectionAction,
): SpectraSelection {
    const state = restrictSpectraSelection(current, visible)
    const index = visible.indexOf(key)
    if (index < 0) return state
    if (action === 'single') return {keys: [key], anchor: key, active: key}

    const keys = new Set(state.keys)
    if (action === 'toggle') {
        if (keys.has(key)) keys.delete(key)
        else keys.add(key)
        return {keys: visible.filter((item) => keys.has(item)), anchor: key, active: key}
    }

    const anchor = state.anchor ?? key
    const start = visible.indexOf(anchor)
    const range = visible.slice(Math.min(start, index), Math.max(start, index) + 1)
    if (action === 'range') return {keys: range, anchor, active: key}
    for (const item of range) keys.add(item)
    return {keys: visible.filter((item) => keys.has(item)), anchor, active: key}
}

export function acousticPeriodKey({ts, objectId}: AcousticPeriod) {
    return JSON.stringify([ts, objectId])
}

/** Показывает календарную дату и время замера с точностью до микросекунд. */
export function describeAcousticPeriod({ts, objectId}: AcousticPeriod) {
    const time = formatMeasurementDate(ts, acousticDateFormatter)
    return objectId === null ? time : `${time} · Объект ${objectId}`
}

export function acousticRecordKey(
    id: number | string,
    {source, recordKind, recordId}: AcousticRecord,
) {
    return JSON.stringify([id, source, recordKind, recordId])
}

export function getFulcrumNumbers(fulcrums: {id: string; number?: unknown}[]) {
    const numbers = fulcrums.map((item) => Number(item.number ?? item.id.replace(/^f/, '')))
    return [
        ...new Set(numbers.filter((number) => Number.isSafeInteger(number) && number > 0)),
    ].sort((a, b) => a - b)
}

export function acousticFilter({acsType, acsMode}: AcousticRecord) {
    if (acsType === 1) return acsMode === 2 ? 'envelope' : 'spectrum'
    if (acsType === 2) return 'signal'
    if (acsType === 3) return 'scalar'
}

const units: Record<number, string> = {
    0: 'мВ',
    1: 'Ускор(м/с²)',
    2: 'Скор(мм/с)',
    3: 'Прмщ(мм)',
    4: 'Прмщ(мкм)',
    5: 'ЭИ',
    6: 'n',
    7: 'g',
    8: 'В',
    9: 'А',
    10: 'Вт',
    11: '°C',
    12: '°F',
    13: 'Def',
    14: 'Прмщ(мил)',
    16: 'Гц',
    17: '°',
    18: '%',
    19: '%',
    20: '%',
    24: 'об/мин',
    25: 'дюйм/с',
    26: '%',
    27: 'рад',
}
const logUnits: Record<number, string> = {
    0: 'дБ',
    1: 'Ускор(дБ)',
    2: 'Скор(дБ)',
    3: 'Прмщ(дБ)',
    4: 'Прмщ(дБ)',
    5: 'ЭИ(дБ)',
    7: 'дБ',
    8: 'Напр(дБ)',
    9: 'Ток(дБ)',
    10: 'Мощность(дБ)',
    13: 'дБ',
    14: 'Прмщ(дБ)',
}
const directions: Record<number, {short: string; full: string}> = {
    1: {short: 'верт.', full: 'Вертикальное'},
    2: {short: 'гор.', full: 'Горизонтальное'},
    3: {short: 'верт./гор.', full: 'Вертикальное / горизонтальное'},
    4: {short: 'осев.', full: 'Осевое'},
    5: {short: 'верт./осев.', full: 'Вертикальное / осевое'},
    6: {short: 'гор./осев.', full: 'Горизонтальное / осевое'},
    7: {short: 'верт./гор./осев.', full: 'Вертикальное / горизонтальное / осевое'},
    8: {short: '2-е гор.', full: 'Второе горизонтальное'},
    16: {short: 'тахо', full: 'Тахометр'},
}

const axialDisplacement = {short: 'ос. сдвиг', full: 'Осевой сдвиг'}

function getAcousticDirection(record: AcousticRecord) {
    if (record.source === 'savedMeasurements' && record.recordKind === 'vector') {
        return directions[record.direction]
    }
    const code = record.direction & 0x1f
    return code === 8 && record.devType === 7 ? axialDisplacement : directions[code]
}

/** Возвращает название направления акустической записи для подписи графика. */
export function describeAcousticDirection(record: AcousticRecord) {
    return getAcousticDirection(record)?.full ?? 'Направление не определено'
}

const spectrumModes: Record<number, string> = {
    1: 'Прям.',
    2: 'Огиб.',
    5: 'Станд.',
    6: 'Гармон.',
    7: 'Фаз.',
    9: 'Полн.',
}
const deviceNames: Record<number, string> = {
    16: 'Falcon',
    18: 'СТД-3300',
    21: 'СТД-500',
    22: 'СТД-510',
}
const scalarModes: Record<number, string> = {
    20: 'Состояние подшипника',
    21: 'СКЗ вибрации',
    22: 'Температура',
    23: 'Частота вращения',
    24: 'Фаза',
    25: 'Эксцесс',
    26: 'Пик-фактор',
    27: 'Среднее',
    28: 'Пик',
    29: 'Размах',
    30: 'Гармоники',
    31: 'Опора',
    32: 'Основание',
    33: 'Тренд',
    34: 'Количественный коэффициент клиппирования',
    35: 'Энергетический коэффициент клиппирования',
    36: 'СКЗ в абсолютной полосе',
    37: 'Среднее',
    38: 'Асимметрия по волне',
    39: 'СКЗ по волне',
    40: 'Пик по волне',
    41: 'Размах по волне',
    42: 'Амплитуда',
    43: 'Фаза 0,5f₀',
    44: 'Фаза 2f₀',
    45: 'Фаза 3f₀',
    46: 'Размах 0,5f₀',
    47: 'Размах 1f₀',
    48: 'Размах 2f₀',
    49: 'Размах 3f₀',
    50: 'Уровень огибающей',
    51: 'Размах огибающей',
    52: 'Эксцесс огибающей',
}
const acousticNumber = new Intl.NumberFormat('ru-RU', {
    maximumSignificantDigits: 12,
    useGrouping: false,
})

const scalarUnitNames: Record<number, string> = {
    1: 'Ускорение',
    2: 'Скорость',
    3: 'Перемещение',
    4: 'Перемещение',
    11: 'Температура',
    12: 'Температура',
    13: 'Состояние подшипника',
    14: 'Перемещение',
    18: 'Ускорение',
    19: 'Скорость',
    20: 'Перемещение',
}

/** Возвращает обозначение единицы амплитуды с учётом сохранённой шкалы. */
export function spectrumAmplitudeUnit({units: code, scale, source}: AcousticRecord) {
    if (source === 'savedMeasurements') {
        if (code === 6) return 'единица не определена (код 6)'
        if (scale === 1) return 'дБ'
        if (!(code in units)) return `код единицы ${code}`
    }
    const unit = scale === 1 ? logUnits[code] : units[code]
    return unit?.match(/\((.*)\)/)?.[1] ?? unit
}

/** Формирует полное название величины для окна скалярного параметра. */
export function describeScalarType({units: code, scale, acsMode}: AcousticRecord) {
    const unit = (scale === 1 ? logUnits[code] : undefined) ?? units[code]
    const name = scalarUnitNames[code]
    if (!unit) return scalarModes[acsMode] ?? 'Скалярный параметр'
    if (!name) return unit
    const symbol = unit.match(/\((.*)\)/)?.[1] ?? unit
    return `${name} (${symbol})`
}

/** Форматирует скаляр и уставки с двумя знаками после точки. */
export function formatScalarNumber(value: number | null | undefined) {
    return value == null ? '—' : value.toFixed(2)
}

/** Читает нижнюю уставку, включая ответы прежних версий API. */
export function scalarLowerSetpoint(record: AcousticRecord) {
    if (record.lowerSetpoint !== undefined) return record.lowerSetpoint
    return record.source === 'archive' ? record.filterFreq : record.legacyFilterFreqRaw
}

/** Возвращает положительную частоту вращения сохранённого спектра в герцах. */
export function getSpectrumRotationFrequencyHz(record: AcousticRecord) {
    const frequency = record.rotationFrequencyHz
    if (
        record.source === 'savedMeasurements' &&
        record.recordKind === 'vector' &&
        record.acsType === 1 &&
        typeof frequency === 'number' &&
        Number.isFinite(frequency) &&
        frequency > 0
    )
        return frequency
}

/** Формирует подпись измерения для списка и представления записи. */
export function describeAcousticRecord(record: AcousticRecord) {
    const point = `${String(record.pointNo).padStart(2, '0')}:`
    if (record.source === 'savedMeasurements' && record.recordKind === 'vector') {
        const rotationFrequency = getSpectrumRotationFrequencyHz(record)
        return [
            point,
            record.acsType === 2 ? 'СИГНАЛ' : 'СПЕКТР',
            getAcousticDirection(record)?.short ?? `напр. ${record.direction}`,
            record.sensorIndex == null ? undefined : `датчик ${record.sensorIndex}`,
            `${acousticNumber.format(record.upperFreq)} Гц`,
            spectrumModes[record.acsMode] ?? `режим ${record.acsMode}`,
            spectrumAmplitudeUnit(record),
            deviceNames[record.devType] ?? `прибор ${record.devType}`,
            record.scale === 0
                ? 'лин.'
                : record.scale === 1
                  ? 'лог.'
                  : record.scale === null
                    ? 'шкала неизвестна'
                    : `шкала ${record.scale}`,
            record.lowHigh === 0 ? 'нч' : record.lowHigh === 1 ? 'вч' : undefined,
            rotationFrequency === undefined
                ? undefined
                : `· F₀ ${acousticNumber.format(rotationFrequency)} Гц`,
        ]
            .filter(Boolean)
            .join(' ')
    }
    const sensorIndex = (record.direction & 0xe0) >> 5
    const directionLabel = getAcousticDirection(record)?.short ?? 'напр. не определено'
    const direction = sensorIndex ? `${directionLabel} ${sensorIndex + 1}` : directionLabel
    const unit = (record.scale === 1 ? logUnits[record.units] : undefined) ?? units[record.units]
    if (record.recordKind === 'scalar') {
        const lower = formatScalarNumber(scalarLowerSetpoint(record))
        const upper = formatScalarNumber(record.upperSetpoint)
        return [
            point,
            'ПАРАМЕТР',
            direction,
            scalarModes[record.acsMode] ?? `режим ${record.acsMode}`,
            unit,
            formatScalarNumber(record.value),
            `[${lower}/${upper}]`,
        ]
            .filter(Boolean)
            .join(' ')
    }
    const spectrum = record.acsType === 1
    const band = record.lowHigh === 0 ? 'нч' : record.lowHigh === 1 ? 'вч' : undefined
    const mode = spectrum ? spectrumModes[record.acsMode] : undefined
    const frequency = `${acousticNumber.format(record.upperFreq)} Гц`
    return [point, spectrum ? 'СПЕКТР' : 'СИГНАЛ', direction, frequency, mode, unit, band]
        .filter(Boolean)
        .join(' ')
}
