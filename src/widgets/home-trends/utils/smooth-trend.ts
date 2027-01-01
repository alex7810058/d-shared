import type {TrendPoint} from './trends'

/** Повторяет сглаживание smoothRmsLeft из Legacy для рассчитанных значений. */
export function smoothTrend(points: TrendPoint[]): TrendPoint[] {
    return points.map((point, index) => {
        if (index === 0 || points.length <= 2) return {...point, index}
        let from = 0
        let to = points.length
        if (points.length > 4) {
            const left = Math.min(index, 4) - Math.max(0, 3 - (points.length - index))
            if (left < 0) return {...point, index}
            from = index - left
            to = index + 1
        }
        const window = points.slice(from, to)
        const squares = window.reduce((sum, item) => sum + item.value ** 2, 0)
        return {...point, index, value: Math.sqrt(squares / window.length)}
    })
}
