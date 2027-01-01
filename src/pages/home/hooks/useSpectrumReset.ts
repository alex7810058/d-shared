import type {SpectrumMarkers} from './useSpectrumMarkers'
import type {SpectrumScales} from './useSpectrumScales'

/** Сбрасывает диапазон и масштаб связанных графиков с клавиатуры или кнопки. */
export function useSpectrumReset(
    markers: SpectrumMarkers,
    scales: SpectrumScales | undefined,
    hasLocalZoom?: () => boolean,
    resetLocalZoom?: () => void,
) {
    function resetScale() {
        if (scales) scales.reset()
        else resetLocalZoom?.()
        markers.cancelSelection()
    }

    function escape(repeat: boolean) {
        const detail = scales?.frequencyZoom?.mode === 'detail'
        const horizontalZoom =
            hasLocalZoom?.() ||
            scales?.hasSignalViewportZoom() ||
            scales?.getUpperViewport() ||
            scales?.overviewViewport
        const hasRange = markers.showRight || detail || horizontalZoom
        if (!hasRange && (!scales || scales.amplitudeFactor === 1)) return false
        if (repeat) return true
        if (hasRange) {
            if (detail || horizontalZoom) {
                if (scales) scales.showFullFrequency()
                else resetLocalZoom?.()
            }
            markers.cancelSelection()
        } else {
            resetScale()
        }
        return true
    }

    return {escape, resetScale}
}
