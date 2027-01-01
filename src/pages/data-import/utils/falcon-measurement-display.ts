import type {FalconMeasurement} from '../api/falcon-reception'

const managerTypes = {1: 'Спектр', 2: 'Сигнал', 3: 'Парам', 4: 'КД'}
const win32Types = {1: 'СПЕКТР', 2: 'СИГНАЛ', 3: 'ПАРАМЕТР', 4: 'КД'}
const directions: Record<number, string> = {
    1: 'Вертикальное',
    2: 'Горизонтальное',
    4: 'Осевое',
    8: 'Второе горизонтальное',
}
const win32Directions: Record<number, string> = {
    3: 'Верт|Горизонт',
    5: 'Верт|Осевое',
    6: 'Горизонт|Осевое',
    7: 'Верт|Горизонт|Осевое',
    8: 'Второе горизонтальное или осевой сдвиг',
    16: 'Таходатчик',
}
const managerDirection: Record<number, string> = {1: 'v', 2: 'h', 4: 'a', 8: 'н'}
const fileDirection: Record<number, string> = {1: 'в', 2: 'г', 4: 'о'}

const managerModes: Record<number, string> = {
    1: 'Прямой',
    2: 'Огибающая',
    3: 'Сигнал+импульс',
    4: 'Тестовый сигнал',
    5: 'Стандартный (Диамех)',
    6: 'Гармоники (Диамех)',
    7: 'Фазовый',
    8: 'Неопознан',
    20: 'Состояние подшипника',
    21: 'Вибрация',
    22: 'Температура',
    23: 'Частота (вращения)',
    24: 'Фаза на частоте вращения',
    25: 'Эксцесс',
    26: 'Пик-фактор',
    27: 'Мат.ожидание',
    28: 'Пик',
    29: 'Размах',
    30: 'Гармоники оборотной частоты',
    31: 'Контурная диаграмма по опоре',
    32: 'Контурная диаграмма по основанию',
    33: 'Тенденция парам.',
    34: 'Количественный коэф. клиппирования',
    35: 'Энергетический коэф. клиппирования',
    36: 'СКЗ',
    37: 'Среднее',
    38: 'Асимметрия по волне',
    39: 'СКЗ по волне',
    40: 'Амплитуда (Пик) по волне',
    41: 'Размах (Пик-Пик) по волне',
    42: 'Амплитуда',
}

const win32Modes: Record<number, string> = {
    3: 'Сигнал+Импульсы от датчика',
    4: 'Тест-Сигнал',
    9: 'Полный',
    23: 'Частота',
    24: 'Фаза fo',
    27: 'Среднее',
    30: 'Гармоники',
    31: 'Опора',
    32: 'Основание',
    33: 'Тренд',
    34: 'Клип.N',
    35: 'Клип.E',
    36: 'СКЗ Абс.',
    40: 'Пик по волне',
    41: 'Размах по волне',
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

// AcsUnits.CaptionLong и коды FalconAcsUnits для оставшихся размерностей.
const managerUnits: Record<number, string> = {
    0: 'Милливольт (мV)',
    1: 'Ускорение (м/с²)',
    2: 'Скорость (мм/с)',
    3: 'Перемещение (мм)',
    4: 'Перемещение (мкм)',
    5: 'Импульсы(ЭИ)',
    6: 'Дополнительные единицы',
    7: '[g]',
    8: 'Напряжение (В)',
    9: 'Ток (А)',
    10: 'Мощность (Вт)',
    11: 'Цельсия (С)',
    12: 'Фаренгейт (F)',
    13: 'Дефект (def)',
    14: 'Перемещение (мил)',
    15: 'СКЗ виброскорости (мм/с)',
    16: 'Частота (Гц)',
    17: 'Фаза (градусы)',
    24: 'Частота вращения (об/мин)',
    25: 'Дюйм в секунду',
    26: '%',
    27: 'рад',
}

const win32ScaledUnits: Record<number, readonly [name: string, linearUnit: string]> = {
    0: ['Напряжение', 'мV'],
    1: ['Ускорение', 'м/с²'],
    2: ['Скорость', 'мм/с'],
    3: ['Перемещение', 'мм'],
    4: ['Перемещение', 'мкм'],
    5: ['Энергетические импульсы', 'ЭИ'],
    7: ['Ускорение', 'g'],
    8: ['Напряжение', 'В'],
    9: ['Ток', 'А'],
    10: ['Мощность', 'Вт'],
    13: ['Дефект подшипника', 'Def'],
    14: ['Перемещение', 'мил'],
}

const win32Units: Record<number, string> = {
    6: 'Доп.Единицы',
    11: 'Температура (°C)',
    12: 'Температура (°F)',
    15: 'Нет',
    18: 'Ускорение (%)',
    19: 'Скорость (%)',
    20: 'Перемещение (%)',
}

function describeWin32Units(code: number, scale?: number) {
    const scaled = win32ScaledUnits[code]
    if (!scaled) return win32Units[code] ?? managerUnits[code] ?? 'Нет'
    const [name, linearUnit] = scaled
    if (scale === 0) return name + ' (' + linearUnit + ')'
    if (scale === 1) return name + ' (дБ)'
    return name
}

function describeDirection(code: number, win32: boolean, sourceDeviceType?: number) {
    if (!win32) return directions[code] ?? '???'
    if (code === 8 && sourceDeviceType !== undefined) {
        return sourceDeviceType === 7 ? 'Ос.сдвиг' : '2 Горизонтальное'
    }
    return win32Directions[code] ?? directions[code] ?? 'Неопознано'
}

const scalarFormat = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: false,
})

function displayTime(value: string) {
    // Falcon передаёт местное время прибора без часового пояса.
    const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}:\d{2}:\d{2})/.exec(value)
    return match ? match[3] + '.' + match[2] + '.' + match[1] + ' ' + match[4] : value
}

/** Формирует подписи записи по её формату и оставляет дату во времени прибора. */
export function describeFalconMeasurement(record: FalconMeasurement, sourceFormat?: string) {
    const {
        sourceAggregate,
        pointNo,
        directionCode,
        functionTypeCode,
        measurementModeCode,
        unitsCode,
    } = record
    const win32 = sourceFormat === 'native-opd-dies-win32-410'
    const opd = sourceFormat?.startsWith('native-opd-')
    const type = (win32 ? win32Types : managerTypes)[functionTypeCode]
    const point = String(pointNo).padStart(2, '0')
    const name = opd
        ? point + (fileDirection[directionCode] ?? '') + sourceAggregate
        : sourceAggregate + ': ' + point + (managerDirection[directionCode] ?? 'n') + '_' + type
    const mode =
        (win32 ? win32Modes[measurementModeCode] : undefined) ??
        managerModes[measurementModeCode] ??
        'Неопознан'
    const units = win32
        ? describeWin32Units(unitsCode, record.opdScale)
        : (managerUnits[unitsCode] ?? 'Нет')

    return {
        name,
        type,
        mode,
        units,
        direction: describeDirection(directionCode, win32, record.opdDeviceType),
        time: displayTime(record.measurementTime),
        scalar: record.scalarValue === null ? null : scalarFormat.format(record.scalarValue),
        frequency: functionTypeCode === 4 ? null : record.upperFrequencyHz + ' Гц',
    }
}
