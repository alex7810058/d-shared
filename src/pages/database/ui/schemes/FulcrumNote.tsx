import {fulcrumBearingLetter, nestedItems, schemeNoteOffset} from '@/entities/aggregate'
import {fulcrumVibrationRows, type Diagnosis} from '@/entities/diagnosis'
import {Button} from '@/shared/ui/button'

import {useFulcrumNote} from '../../hooks/useFulcrumNote'
import type {SchemeKind} from '../../model/schemes'
import {textValue, type DraftItem} from '../../utils/utils'

export function FulcrumNote({
    item,
    imageWidth,
    bearings,
    vertical,
    vibrations,
    scheme,
    save,
}: {
    item: DraftItem
    imageWidth?: number
    bearings: unknown
    vertical?: boolean
    vibrations?: Diagnosis['vibrations']
    scheme: SchemeKind
    save?: (offset: {dx: number; dy: number}) => void
}) {
    const {ref, start, style, line} = useFulcrumNote(item, scheme, save, imageWidth)
    const letter = fulcrumBearingLetter(nestedItems(bearings), item.id)
    const number = textValue(item.number) || item.id.match(/(\d+)$/)?.[1] || item.id
    return (
        <>
            <svg
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible"
            >
                {schemeNoteOffset(item, scheme).showArrow !== false && (
                    <line {...line} stroke="#374151" strokeWidth="1" />
                )}
            </svg>
            <Button
                ref={ref}
                type="button"
                variant="outline"
                aria-label={`Выноска опоры ${number}`}
                onMouseDown={start}
                className="absolute z-20 flex h-auto w-fit cursor-move flex-col items-start gap-0 rounded-none border border-gray-700 bg-white px-0.75 py-px font-mono text-sm leading-tight font-normal text-gray-700 shadow-none transition-none"
                style={style}
            >
                <span>
                    {textValue(item.name).trim() || (letter ? `${number} ${letter}` : number)}
                </span>
                {fulcrumVibrationRows(vibrations, Number(number), vertical).map((row) => (
                    <span key={row}>{row}</span>
                ))}
            </Button>
        </>
    )
}
