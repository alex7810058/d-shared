import type {EChartsType} from 'echarts/core'
import {describe, expect, it, vi} from 'vitest'

import {createSpectrumHarmonicsRenderer} from './spectrum-harmonics'

describe('гармоники спектра', () => {
    it('берёт цвет из профиля только для гармоник без собственной палитры подшипника', () => {
        const added: Array<{style: {stroke: string}}> = []
        const chart = {
            getHeight: () => 200,
            getZr: () => ({add: (line: (typeof added)[number]) => added.push(line)}),
            convertToPixel: (_axis: unknown, x: number) => x,
            containPixel: () => true,
        } as unknown as EChartsType
        const render = createSpectrumHarmonicsRenderer(chart)
        const lines = [
            {frequencyHz: 10, dashed: false},
            {frequencyHz: 25, dashed: true, color: '#336699'},
        ]
        render(lines, {top: 10, bottom: 20})
        expect(added[0]?.style.stroke).toBe('#0080c0')
        render(lines, {top: 10, bottom: 20}, undefined, '#bbccdd')
        expect(added.map((line) => line.style.stroke)).toEqual(['#bbccdd', '#336699'])
    })

    it('переводит частоту в F₀ и скрывает линии за границами области графика', () => {
        using _canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
        const height = vi.fn<() => number>(() => 200)
        const added: Array<{
            ignore: boolean
            x: number
            y: number
            shape: {x1: number}
            style: {text?: string}
        }> = []
        const chart = {
            getHeight: height,
            getWidth: () => 110,
            getZr: () => ({add: (line: (typeof added)[number]) => added.push(line)}),
            convertToPixel: (_axis: unknown, x: number) => x * 10,
            containPixel: (_grid: unknown, [x = Number.NaN]: number[]) => x >= 0 && x <= 100,
        } as unknown as EChartsType
        const render = createSpectrumHarmonicsRenderer(chart)
        render(
            [
                {frequencyHz: 25, dashed: false, label: '1 н.о\n25'},
                {frequencyHz: 26, dashed: true, label: '1 т.к\n26'},
                {frequencyHz: 250, dashed: true, label: '1 в.о\n250'},
                {frequencyHz: 275, dashed: true},
            ],
            {top: 10, bottom: 20},
            25,
        )
        expect(added).toHaveLength(6)
        expect(added[1]?.style.text).toBe('1 н.о\n25')
        expect(added[0]?.shape.x1).toBe(10)
        expect(added[3]?.y).toBeGreaterThan(added[1]?.y ?? 0)
        expect(added[5]?.x).toBeLessThan(100)
        height.mockReturnValue(96)
        render([{frequencyHz: 25, dashed: false, label: '1 н.о\n25'}], {top: 32, bottom: 32}, 25)
        expect(added[1]?.ignore).toBe(false)
        render([{frequencyHz: 25, dashed: false}], {top: 10, bottom: 20}, 25)
        expect(added[0]?.ignore).toBe(false)
        expect(added[1]?.ignore).toBe(true)
        render([], {top: 10, bottom: 20})
        expect(added.every(({ignore}) => ignore)).toBe(true)
    })
})
