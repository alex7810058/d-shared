import type {Diagnosis} from '@/entities/diagnosis'
import {Button} from '@/shared/ui/button'

import type {SchemeKind, SchemeMode, SchemeRect} from '../../model/schemes'
import {schemeElementName} from '../../utils/aggregate-schemes'
import {schemeCanvasPosition} from '../../utils/scheme-canvas'
import type {DraftItem} from '../../utils/utils'
import {FulcrumNote} from './FulcrumNote'

const colors = {
    shaft: '#10B981',
    fulcrum: '#F59E0B',
    transmission: '#8B5CF6',
    supplement: '#EC4899',
} as const
const names = {
    shaft: 'вала',
    fulcrum: 'опоры',
    transmission: 'передачи',
    supplement: 'довеска',
} as const

export function SchemeArea({
    item,
    mode,
    scheme,
    imageSize,
    active,
    editable,
    select,
    start,
    bearings,
    vertical,
    vibrations,
    saveNote,
    moving,
}: {
    item: DraftItem
    mode: Exclude<SchemeMode, 'text'>
    scheme: SchemeKind
    imageSize?: {width: number; height: number}
    active: boolean
    editable: boolean
    moving: {id: string; rect: SchemeRect} | null
    bearings: unknown
    vertical?: boolean
    vibrations?: Diagnosis['vibrations']
    saveNote?: (offset: {dx: number; dy: number}) => void
    select: () => void
    start: (
        event: React.MouseEvent,
        item: DraftItem,
        resize: boolean | 'tl' | 'tr' | 'bl' | 'br',
    ) => void
}) {
    const position = schemeCanvasPosition(item, scheme, imageSize)
    if (!position) return null
    const {rect, unit} = moving?.id === item.id ? {rect: moving.rect, unit: '%' as const} : position
    const name = schemeElementName(item, mode)
    const color = colors[mode]
    return (
        <div
            aria-label={`Область ${names[mode]} ${name}`}
            className="absolute"
            style={{
                left: `${rect.x}${unit}`,
                top: `${rect.y}${unit}`,
                width: `${rect.width}${unit}`,
                height: `${rect.height}${unit}`,
                border: `2px solid ${color}`,
                backgroundColor: `${color}33`,
            }}
        >
            <Button
                variant="ghost"
                type="button"
                aria-label={`Выбрать область ${names[mode]} ${name}`}
                className="absolute inset-0 h-full w-full rounded-none bg-transparent p-0 hover:bg-transparent"
                onMouseDown={(event) => {
                    if (active && editable) start(event, item, false)
                }}
                onClick={select}
            />
            {active &&
                editable &&
                (
                    [
                        ['tl', 'верхний левый', '-top-1.5 -left-1.5 cursor-nwse-resize'],
                        ['tr', 'верхний правый', '-top-1.5 -right-1.5 cursor-nesw-resize'],
                        ['bl', 'нижний левый', '-bottom-1.5 -left-1.5 cursor-nesw-resize'],
                        ['br', 'нижний правый', '-bottom-1.5 -right-1.5 cursor-nwse-resize'],
                    ] as const
                ).map(([corner, label, position]) => (
                    <Button
                        key={corner}
                        variant="outline"
                        type="button"
                        size="icon"
                        aria-label={`Изменить ${label} угол ${names[mode]} ${name}`}
                        className={`absolute size-3 rounded-sm bg-white p-0 ${position}`}
                        style={{borderColor: color}}
                        onMouseDown={(event) => start(event, item, corner)}
                    />
                ))}
            {mode === 'fulcrum' && (
                <FulcrumNote
                    item={item}
                    imageWidth={imageSize?.width}
                    bearings={bearings}
                    vertical={vertical}
                    vibrations={vibrations}
                    scheme={scheme}
                    save={saveNote}
                />
            )}
        </div>
    )
}
