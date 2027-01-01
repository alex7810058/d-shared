export const spectrumViewModes = ['3D', '2D', 'Поднятый'] as const
export const spectrumFills = ['Без заливки', 'Заливка цветом', 'Заливка фоном'] as const
export type SpectrumViewMode = (typeof spectrumViewModes)[number]
export type SpectrumFill = (typeof spectrumFills)[number]
export type SpectrumHarmonicsMode = 'none' | 'marker' | 'rotation' | 'bearing'
/** Вертикальная линия гармоники и её необязательная подпись. */
export type SpectrumHarmonicLine = {
    frequencyHz: number
    dashed: boolean
    color?: string
    label?: string
}
export type SpectrumDisplay = {view: SpectrumViewMode; fill: SpectrumFill}
export type SpectrumOverviewDisplay = SpectrumDisplay & {activeKey: string; spacing: number}
export type SpectrumOverviewCurve = {
    key: string
    color: string
    step: number
    data: [number, number | null][]
}
export type SpectrumSectionCurve = SpectrumOverviewCurve & {pointNo: number | null; label: string}
export type SpectrumSectionPoint = Pick<
    SpectrumSectionCurve,
    'key' | 'pointNo' | 'label' | 'color'
> & {
    amplitude: number | null
}
export type SpectrumAmplitudeBounds = {min: number; max: number}
export type SpectrumOverviewMarkers = {left?: number; right?: number; selectingRight: boolean}

export const initialSpectrumDisplay: SpectrumDisplay = {view: '2D', fill: 'Без заливки'}
/** Отдельный холст для маркеров и гармоник позволяет двигать их без перерисовки кривых. */
export const spectrumOverlayOptions = {silent: true, zlevel: 1} as const
export const initialSpectrumSpacing = 12
export const spectrumSpacingShortcuts = ' Shift+ArrowUp Shift+ArrowDown'
