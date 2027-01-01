/** Преобразует карту кодов справочника в варианты выбора. */
function parameterOptions(labels: Record<string, string>) {
    return Object.entries(labels).map(([value, label]) => ({value, label}))
}

export const frequencyOptions = parameterOptions({
    All: 'Все',
    Low: 'Только НЧ',
    LowHigh: 'Сначала НЧ, затем ВЧ',
    HighLow: 'Сначала ВЧ, затем НЧ',
    High: 'Только ВЧ',
})
export const spectrumOptions = parameterOptions({
    Ordinary: 'Прямые',
    Rounded: 'Огибающие',
    Full: 'Полные',
})
export const unitOptions = parameterOptions({
    Accel: 'Ускорение',
    Speed: 'Скорость',
    Shift: 'Перемещение',
})
export const directionOptions = parameterOptions({
    Vert: 'Вертикальное',
    Horz: 'Горизонтальное',
    Axial: 'Осевое',
})
export const temperatureOptions = parameterOptions({Celsius: '°C', Fahrenheit: '°F'})
export const modelOptions = parameterOptions({
    0: 'Авто',
    1: 'Линейная',
    2: 'Логарифмическая',
    3: 'Полиномиальная',
    4: 'Степенная',
    5: 'Экспоненциальная',
})
export const scalarOptions = parameterOptions({
    20: 'Дефект подшипника',
    21: 'СКЗ',
    27: 'Среднее',
    29: 'Размах',
    25: 'Эксцесс',
    26: 'Пик-фактор',
    28: 'Пик',
    50: 'Огиб. уровень',
    51: 'Огиб. размах',
    22: 'Температура',
    23: 'Частота',
    24: 'Фаза',
    34: 'Колич. коэф. клиппирования',
    35: 'Энерг. коэф. клиппирования',
    33: 'Тенденция параметров',
})

export const processingOptions = {
    noLeftExtension: 'не расширять зону интереса на 1 канал слева',
    noRightExtension: 'не расширять зону интереса на 1 канал справа',
    averageWide: 'границы определения среднего',
    peakMatchHarmonic: 'проверка на совпадение пика с гармониками Fоб',
    ratioWide: 'учитывать соотношение R в зоне и R по всему спектру',
    noAmplitudeCheck: 'не проверять порог амплитуды для параметра R',
} as const
