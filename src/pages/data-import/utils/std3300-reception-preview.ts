import type {Std3300ReceptionPreviewRecord} from '../api/std3300-reception-preview'

// Коды и подписи из UnitCfg/Acoustic.h и UnitCfg/Acoustic.cpp в Legacy.
const types: Record<number, string> = {
    1: 'СПЕКТР',
    2: 'СИГНАЛ',
    3: 'ПАРАМЕТР',
    4: 'КД',
    5: 'ВЫБЕГ',
    6: 'ЧХ',
}
const modes: Record<number, string> = {
    1: 'Прямой',
    2: 'Огибающая',
    3: 'Сигнал+Импульсы от датчика',
    4: 'Тест-Сигнал',
    9: 'Полный',
    20: 'Состояние подшипника',
    21: 'Вибрация',
    22: 'Температура',
    23: 'Частота',
    24: 'Фаза fo',
    25: 'Эксцесс',
    26: 'Пик-фактор',
    27: 'Среднее',
    28: 'Пик',
    29: 'Размах',
    30: 'Гармоники',
    31: 'Опора',
    32: 'Основание',
    33: 'Тренд',
    34: 'Клип.N',
    35: 'Клип.E',
    36: 'СКЗ Абс.',
    37: 'Среднее',
    38: 'Асимметрия по волне',
    39: 'СКЗ по волне',
    40: 'Пик по волне',
    41: 'Размах по волне',
    42: 'Амплитуда',
    43: 'Фаза 0.5fo',
    44: 'Фаза 2fo',
    45: 'Фаза 3fo',
    46: 'Размах 0.5fo',
    47: 'Размах 1fo',
    48: 'Размах 2fo',
    49: 'Размах 3fo',
    50: 'Огиб.уровень',
    51: 'Огиб.размах',
}
const directions: Record<number, string> = {
    1: 'Вертикальное',
    2: 'Горизонтальное',
    3: 'Верт|Горизонт',
    4: 'Осевое',
    5: 'Верт|Осевое',
    6: 'Горизонт|Осевое',
    7: 'Верт|Горизонт|Осевое',
    8: '2 Горизонтальное',
    16: 'Таходатчик',
}
const directionLetters: Record<number, string> = {1: 'в', 2: 'г', 4: 'о'}
const units: Record<number, string> = {
    6: 'Доп.Единицы',
    11: 'Температура(°C)',
    12: 'Температура(F)',
    16: 'Частота,Гц',
    17: 'Фаза,Град.',
    18: 'Ускорение (%)',
    19: 'Скорость (%)',
    20: 'Перемещение (%)',
    24: 'Частота вращения,об/мин',
    25: 'дюйм/секунду',
    26: 'проценты',
    27: 'Радиан',
}
const scaledUnits: Record<number, readonly [label: string, suffix: string]> = {
    0: ['', 'мV'],
    1: ['Ускорение', '(м/с2)'],
    2: ['Скорость', '(мм/с)'],
    3: ['Перемещение', '(мм)'],
    4: ['Перемещение', '(мкм)'],
    5: ['Энергетические импульсы(ЭИ)', ''],
    7: ['', 'g'],
    8: ['Напряжение', '(В)'],
    9: ['Ток', '(А)'],
    10: ['Мощность', '(Вт)'],
    13: ['Дефект подшипника', '(Def)'],
    14: ['Перемещение', '(мил)'],
}
const inputs: Record<number, string> = {
    0: 'Линейный вход',
    1: 'Вход усилителя заряда 1',
    2: 'Вход усилителя заряда 2',
    8: 'Автоматическое определение',
}

/** Возвращает код агрегата для группировки записей в просмотре. */
export function getStd3300PreviewUnit({sourceUnitId}: Std3300ReceptionPreviewRecord) {
    const end = sourceUnitId.indexOf(' ')
    return end > 0 ? sourceUnitId.slice(0, end) : sourceUnitId
}

/** Формирует имя записи из номера опоры, направления и исходного кода агрегата. */
export function getStd3300PreviewName(record: Std3300ReceptionPreviewRecord) {
    const point = record.pointNo.toString().padStart(2, '0')
    const direction = directionLetters[record.direction & 0x1f] ?? ''
    return `${point}${direction}${record.sourceUnitId}`
}

function formatUnits(record: Std3300ReceptionPreviewRecord) {
    const scaled = scaledUnits[record.units]
    if (!scaled) return units[record.units] ?? '<б/р>'
    return scaled[0] + (record.scale === 1 ? '(дБ)' : scaled[1])
}

/** Формирует поля выбранной записи для просмотра и распаковки. */
export function getStd3300PreviewDetails(
    record: Std3300ReceptionPreviewRecord,
    number: number,
    unitLabel: string,
) {
    const index = record.direction >> 5
    const direction = directions[record.direction & 0x1f] ?? 'Неопознано'
    const scale = ['Линейный', 'Логарифмический'][record.scale]
    return [
        ['Имя', getStd3300PreviewName(record)],
        ['Номер', number],
        [unitLabel, getStd3300PreviewUnit(record), 'unit'],
        ...(record.deviceCivilTime
            ? ([['Время измерения', record.deviceCivilTime.replace('T', ' ')]] as const)
            : []),
        ['Тип', types[record.acsType] ?? 'Неопознан'],
        ['Опора', record.pointNo],
        ['Режим', modes[record.acsMode] ?? 'Неопознан'],
        ['Единицы измерения', formatUnits(record)],
        ['Направление измерения', index ? `${direction}${index + 1}` : direction],
        ['Верхняя частота рабочего диапазона', record.upperFreq],
        ['Частота фильтра', record.filterFreq?.toLocaleString('ru-RU', {maximumFractionDigits: 3})],
        ['Число отсчётов', record.size],
        ['Число усреднений', record.numAvg],
        ['Масштаб', scale],
        ['Вход', inputs[record.input]],
        ['Коэффиц. усиления', record.gainCode],
    ] as const
}
