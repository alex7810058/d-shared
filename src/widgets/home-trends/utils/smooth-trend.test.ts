import {describe, expect, it} from 'vitest'

import {smoothTrend} from './smooth-trend'

describe('сглаживание тренда по СКЗ', () => {
    it('сохраняет первую точку и вычисляет СКЗ всех точек для короткого ряда', () => {
        const points = [1, 2, 3].map((value, index) => ({
            runId: index + 1,
            time: index,
            index,
            value,
        }))
        const result = smoothTrend(points)
        expect(result[0]?.value).toBe(1)
        expect(result[1]?.value).toBeCloseTo(Math.sqrt(14 / 3))
        expect(result[2]?.value).toBeCloseTo(Math.sqrt(14 / 3))
    })
    it('использует окно из последних пяти значений с сокращением у конца', () => {
        const points = [1, 2, 3, 4, 5, 6, 7].map((value, index) => ({
            runId: index + 1,
            time: index,
            index,
            value,
        }))
        const result = smoothTrend(points)
        expect(result[4]?.value).toBeCloseTo(Math.sqrt(55 / 5))
        expect(result[6]?.value).toBeCloseTo(Math.sqrt((25 + 36 + 49) / 3))
    })
})
