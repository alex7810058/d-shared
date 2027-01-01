import {useState, type KeyboardEventHandler} from 'react'

import type {loadAggregateScheme, SchemeKind} from '@/entities/aggregate'
import type {DiagnosisSchemeMarker} from '@/entities/diagnosis/utils/diagnosis-scheme'

import type {useSchemeDiagnosis} from '../hooks/useSchemeDiagnosis'
import type {Diagnosis} from '../model/diagnosis'
import {schemeAreas, markerDescription} from '../utils/scheme-areas'
import {SchemeTargetMenu} from './SchemeTargetMenu'
import {SchemeTextDialog} from './SchemeTextDialog'

type Size = {width: number; height: number}
export function DiagnosisSchemeAreas({
    data,
    kind,
    size,
    surface,
    markers,
    vibrations,
    parameters,
    onSpectra,
    selected,
    setSelected,
    onNavigate,
}: {
    onNavigate: KeyboardEventHandler<HTMLButtonElement>
    selected?: string
    setSelected: (key: string) => void
    data: Awaited<ReturnType<typeof loadAggregateScheme>> | undefined
    kind: SchemeKind
    size: Size
    surface: Size
    markers: DiagnosisSchemeMarker[]
    vibrations: Diagnosis['vibrations']
    parameters: ReturnType<typeof useSchemeDiagnosis>['select']
    onSpectra?: (number: number, envelope: boolean) => void
}) {
    // При сбое обновления убираем старые меню, сохраняя ввод в открытом диалоге текста.
    const areas = data ? schemeAreas(data, kind, size, surface, vibrations) : []
    const [text, setText] = useState<{id: string; text: string}>()
    return (
        <div className="pointer-events-none absolute inset-0 isolate overflow-hidden">
            <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
                {areas.map(
                    ({id, note}) =>
                        note?.showArrow && <line key={id} {...note.line} stroke="#374151" />,
                )}
            </svg>
            {areas.map((area, index) => {
                const key = area.kind + ':' + area.id
                const marker = markers.find(
                    ({defect}) =>
                        defect.schemeTarget?.id === area.id &&
                        defect.schemeTarget.kind === area.kind,
                )
                return (
                    <SchemeTargetMenu
                        key={key}
                        area={area}
                        scheme={kind}
                        onNavigate={onNavigate}
                        zIndex={areas.length - index}
                        description={marker && markerDescription(marker)}
                        selected={key === selected}
                        focus={() => setSelected(key)}
                        onSpectra={onSpectra}
                        parameters={parameters}
                        editText={() => setText({id: area.id, text: area.label})}
                    />
                )
            })}
            {text && <SchemeTextDialog item={text} close={() => setText(undefined)} />}
        </div>
    )
}
