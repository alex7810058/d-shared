// Date и ECharts хранят миллисекунды. Остаток из PostgreSQL нужен для порядка и прогноза.
export type TrendTime = {time: number; micros?: number}

/** Сохраняет последние три знака доли секунды отдельно от времени UTC в миллисекундах. */
export function trendTime(date: string): TrendTime {
    const tail = /[.][0-9]{3}([0-9]{1,3})/.exec(date)?.[1]
    const time = Date.parse(date)
    return tail ? {time, micros: Number(tail.padEnd(3, '0'))} : {time}
}

/** Возвращает разность времён в микросекундах без округления близких точек. */
export function timeDelta(a: TrendTime, b: TrendTime) {
    return (a.time - b.time) * 1000 + (a.micros ?? 0) - (b.micros ?? 0)
}

/** Формирует время для Hub без потери точности архива. */
export function trendIso({time, micros}: TrendTime) {
    const iso = new Date(time).toISOString()
    return micros ? iso.slice(0, -1) + String(micros).padStart(3, '0') + 'Z' : iso
}
