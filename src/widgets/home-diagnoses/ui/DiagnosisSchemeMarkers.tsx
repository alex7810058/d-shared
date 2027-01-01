import type {DiagnosisSchemeMarker} from '@/entities/diagnosis/utils/diagnosis-scheme'
import {SchemeDefectIcon} from '@/shared/ui/scheme-defect-icon'

export function DiagnosisSchemeMarkers({markers}: {markers: DiagnosisSchemeMarker[]}) {
    return markers.map(({key, defect, left, top}) => (
        <span
            key={key}
            aria-hidden="true"
            className="motion-safe:animate-diagnosis-scheme-blink pointer-events-none absolute z-10 inline-flex -translate-x-1/2 -translate-y-1/2 items-center"
            style={{left: `${left}%`, top: `${top}%`}}
        >
            <SchemeDefectIcon
                probability={defect.probabilityLevel}
                strength={defect.strengthLevel}
            />
        </span>
    ))
}
