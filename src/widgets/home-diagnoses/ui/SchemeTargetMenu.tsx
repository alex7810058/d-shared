import {useContext, type KeyboardEventHandler} from 'react'

import type {SchemeKind} from '@/entities/aggregate'
import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {
    ContextMenu,
    ContextMenuTrigger,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuSeparator,
    ContextMenuCheckboxItem,
} from '@/shared/ui/context-menu'

import type {useSchemeDiagnosis} from '../hooks/useSchemeDiagnosis'
import {SchemeActionsContext} from '../model/scheme-actions'
import type {SchemeArea} from '../utils/scheme-areas'
import {SchemeBlockMenuItems} from './SchemeBlockMenuItems'

export function SchemeTargetMenu({
    area,
    scheme,
    description,
    zIndex,
    selected,
    focus,
    onNavigate,
    parameters,
    onSpectra,
    editText,
}: {
    area: SchemeArea
    scheme: SchemeKind
    description?: string
    zIndex: number
    selected: boolean
    focus: () => void
    onNavigate: KeyboardEventHandler<HTMLButtonElement>
    parameters: ReturnType<typeof useSchemeDiagnosis>['select']
    onSpectra?: (number: number, envelope: boolean) => void
    editText: () => void
}) {
    const actions = useContext(SchemeActionsContext)
    const {id, kind, label, number, note} = area
    const name = description ? `${label}: ${description}` : label
    const spectra = kind === 'fulcrum' || kind === 'note'
    const annotation = kind === 'text' || kind === 'note'
    const properties = () => {
        if (actions?.saving) return
        if (kind === 'text') editText()
        else if (kind !== 'note') actions?.showProperties({kind, id})
    }
    const showParameters = (all: boolean) => {
        if (kind !== 'note' && kind !== 'text' && kind !== 'block')
            parameters({kind, id}, label, all, number)
    }
    return (
        <ContextMenu
            onOpenChange={(open) => {
                if (open) focus()
            }}
        >
            <ContextMenuTrigger asChild>
                <Button
                    type="button"
                    variant="ghost"
                    className={cn(
                        'pointer-events-auto absolute block overflow-hidden rounded-none bg-transparent p-0 text-left transition-none hover:bg-transparent',
                        selected && 'outline-primary outline-solid outline-1 -outline-offset-1',
                        note &&
                            'border border-gray-700 bg-white px-0.75 py-px font-mono text-sm leading-tight font-normal text-gray-700 hover:bg-white hover:text-gray-700',
                        kind === 'text' && 'font-normal whitespace-pre-wrap',
                    )}
                    style={{...area.style, zIndex}}
                    aria-label={name}
                    title={name}
                    data-scheme-target={kind + ':' + id}
                    onKeyDown={(event) => {
                        onNavigate(event)
                        if (
                            event.key === 'Enter' &&
                            !event.ctrlKey &&
                            !event.shiftKey &&
                            !event.metaKey
                        ) {
                            event.preventDefault()
                            if (selected) properties()
                        }
                    }}
                    aria-pressed={selected}
                    onClick={(event) => {
                        if (!event.ctrlKey || !event.shiftKey) focus()
                    }}
                    onDoubleClick={properties}
                    onContextMenu={(event) => {
                        if (event.ctrlKey || event.shiftKey) event.preventDefault()
                    }}
                >
                    {kind === 'text' && label}
                    {note && (
                        <>
                            <span className="block">{note.heading}</span>
                            {note.rows.map((row) => (
                                <span className="block" key={row}>
                                    {row}
                                </span>
                            ))}
                        </>
                    )}
                </Button>
            </ContextMenuTrigger>
            <ContextMenuContent aria-label={`Действия: ${label}`}>
                {spectra && (
                    <>
                        <ContextMenuItem
                            disabled={!onSpectra || !number}
                            onSelect={() => {
                                if (number) onSpectra?.(number, false)
                            }}
                        >
                            Спектры
                        </ContextMenuItem>
                        <ContextMenuItem
                            disabled={!onSpectra || !number}
                            onSelect={() => {
                                if (number) onSpectra?.(number, true)
                            }}
                        >
                            Спектры огиб.
                        </ContextMenuItem>
                        <ContextMenuSeparator />
                    </>
                )}
                {kind === 'block' ? (
                    <SchemeBlockMenuItems properties={properties} />
                ) : annotation ? (
                    <>
                        {note && (
                            <ContextMenuCheckboxItem
                                checked={note.showArrow}
                                disabled={!actions || actions.saving}
                                onCheckedChange={(checked) =>
                                    void actions?.saveAnnotation({
                                        kind: 'note',
                                        id,
                                        scheme,
                                        showArrow: checked === true,
                                    })
                                }
                            >
                                Выноска
                            </ContextMenuCheckboxItem>
                        )}
                        <ContextMenuItem disabled>Удалить</ContextMenuItem>
                    </>
                ) : (
                    <>
                        <ContextMenuItem onSelect={() => showParameters(false)}>
                            Параметры
                        </ContextMenuItem>
                        {kind === 'fulcrum' && (
                            <ContextMenuItem onSelect={() => showParameters(true)}>
                                Все параметры
                            </ContextMenuItem>
                        )}
                    </>
                )}
                {kind !== 'note' && kind !== 'block' && (
                    <>
                        {kind !== 'fulcrum' && <ContextMenuSeparator />}
                        <ContextMenuItem
                            disabled={!actions || actions.saving}
                            onSelect={properties}
                        >
                            Свойства
                        </ContextMenuItem>
                    </>
                )}
            </ContextMenuContent>
        </ContextMenu>
    )
}
