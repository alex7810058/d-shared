import {expect, test} from 'vitest'

import {getSpectrumOverviewLayout} from './spectrum-overview-layout'

test.each([2, 3, 15, 50])('3D точно показывает шаг %i при достаточном пространстве', (spacing) => {
    const layout = getSpectrumOverviewLayout('3D', spacing, 3, 1000, 1000)
    expect(layout.xStep).toBe(spacing)
    expect(layout.yStep).toBe(-spacing)
})

test('заданный шаг сжимается в небольшом окне и восстанавливается после расширения', () => {
    const spacing = 49
    const wide = getSpectrumOverviewLayout('3D', spacing, 8, 1200, 1200)
    const narrow = getSpectrumOverviewLayout('3D', spacing, 8, 180, 130)
    const restored = getSpectrumOverviewLayout('3D', spacing, 8, 1200, 1200)
    expect(wide.xStep).toBe(spacing)
    expect(narrow.xStep).toBeGreaterThanOrEqual(0)
    expect(narrow.xStep).toBeLessThan(spacing)
    expect(narrow.yStep).toBe(-narrow.xStep)
    expect(restored.xStep).toBe(spacing)
    expect(restored.yStep).toBe(-spacing)
})

test('поднятый вид смещает только по вертикали и не меняет заданный шаг в 2D или с одной кривой', () => {
    expect(getSpectrumOverviewLayout('Поднятый', 17, 3, 800, 800)).toMatchObject({
        xStep: 0,
        yStep: -17,
    })
    expect(getSpectrumOverviewLayout('2D', 17, 3, 800, 800)).toMatchObject({xStep: 0, yStep: 0})
    expect(getSpectrumOverviewLayout('3D', 17, 1, 800, 800)).toMatchObject({xStep: 0, yStep: 0})
})
