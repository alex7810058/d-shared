import {createPortal} from 'react-dom'

import {Button} from '@/shared/ui/button'

import type {SpectrumMarkers} from '../../hooks/useSpectrumMarkers'
import {useSpectrumReset} from '../../hooks/useSpectrumReset'
import type {SpectrumScales} from '../../hooks/useSpectrumScales'

/** Размещает общий сброс шкал связанных графиков на панели просмотра. */
export function AcousticChartReset({
    slot,
    markers,
    scales,
    onRestoreFocus,
}: {
    slot: HTMLSpanElement
    markers: SpectrumMarkers
    scales: SpectrumScales
    onRestoreFocus?: () => void
}) {
    const {resetScale} = useSpectrumReset(markers, scales)
    return createPortal(
        <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
                resetScale()
                onRestoreFocus?.()
            }}
        >
            Сбросить масштаб
        </Button>,
        slot,
    )
}
