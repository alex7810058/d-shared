import type {SpectrumViewMode} from '../model/spectrum-display'

export const spectrumOverviewGrid = {top: 34, right: 28, bottom: 42, left: 70}

/** Резервирует место для каскада и сохраняет область передней кривой при изменении размеров. */
export function getSpectrumOverviewLayout(
    view: SpectrumViewMode,
    spacing: number,
    count: number,
    width: number,
    height: number,
) {
    const grid = {...spectrumOverviewGrid}
    grid.left = Math.min(grid.left, width / 3)
    grid.right = Math.min(grid.right, width / 6)
    grid.top = Math.min(grid.top, height / 3)
    grid.bottom = Math.min(grid.bottom, height / 3)
    if (view === '2D' || count < 2) return {grid, xStep: 0, yStep: 0}

    const intervals = count - 1
    const availableHeight = height - grid.top - grid.bottom
    const maxYStep = availableHeight / (2 * intervals)
    const maxXStep = (width - grid.left - grid.right) / (2 * intervals)
    const step = Math.min(spacing, maxYStep, ...(view === '3D' ? [maxXStep] : []))
    const xStep = view === '3D' ? step : 0
    const yStep = -step
    grid.top -= yStep * intervals
    grid.right += xStep * intervals
    return {grid, xStep, yStep}
}

/** Помещает активную кривую в начало порядка от передней к дальней. */
export function orderSpectrumOverviewCurves<T extends {key: string}>(
    curves: T[],
    activeKey: string,
) {
    const index = curves.findIndex(({key}) => key === activeKey)
    const active = curves[index]
    return active && index > 0
        ? [active, ...curves.slice(0, index), ...curves.slice(index + 1)]
        : curves
}
