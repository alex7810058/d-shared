import {useRef, useState, type KeyboardEvent, type ReactNode} from 'react'
import {toast} from 'sonner'

import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {
    ContextMenu,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuTrigger,
} from '@/shared/ui/context-menu'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogTitle,
} from '@/shared/ui/dialog'

import {
    AcousticDeleteUnavailableError,
    type AcousticDeleteAction,
    type AcousticDeleteDraft,
} from '../../hooks/useAcousticDeletion'
import type {SpectraListSelection} from '../../hooks/useSpectraSelection'
import {describeAcousticPeriod} from '../../utils/utils'

export type SpectraListRow = {key: string; label: string; detail?: string; action?: ReactNode}

export function SpectraList({
    name,
    rows,
    selection,
    className,
    empty,
    onActivate,
    disabled = false,
    showCheckbox = true,
    deletionScope,
    deletion,
}: {
    name: string
    rows: SpectraListRow[]
    selection: SpectraListSelection
    className?: string
    empty?: ReactNode
    onActivate?: (key: string, trigger: HTMLButtonElement) => void
    disabled?: boolean
    showCheckbox?: boolean
    deletionScope?: 'dates' | 'records'
    deletion?: AcousticDeleteAction
}) {
    const menuRows = useRef<SpectraListRow[]>([])
    const menuTrigger = useRef<HTMLElement | null>(null)
    const requestId = useRef(0)
    const applying = useRef(false)
    const [deleteRows, setDeleteRows] = useState<SpectraListRow[] | null>(null)
    const [deleteDraft, setDeleteDraft] = useState<AcousticDeleteDraft | null>(null)
    const [preparing, setPreparing] = useState(false)
    const [confirming, setConfirming] = useState(false)
    async function prepareDelete() {
        const selected = menuRows.current
        const id = ++requestId.current
        setDeleteRows(selected)
        setDeleteDraft(null)
        if (!deletion?.ready) return
        setPreparing(true)
        try {
            const draft = await deletion.prepare(selected.map(({key}) => key))
            if (requestId.current === id) setDeleteDraft(draft)
        } catch {
            if (requestId.current === id) {
                toast.error('Не удалось подготовить удаление')
                setDeleteRows(null)
            }
        } finally {
            if (requestId.current === id) setPreparing(false)
        }
    }
    async function confirmDelete() {
        if (!deletion || !deleteDraft || applying.current) return
        applying.current = true
        setConfirming(true)
        try {
            await deletion.apply(deleteDraft)
            setDeleteRows(null)
            setDeleteDraft(null)
        } catch (error) {
            toast.error(
                error instanceof AcousticDeleteUnavailableError
                    ? 'Удаление недоступно'
                    : 'Проверьте состояние измерений',
            )
            setDeleteRows(null)
            setDeleteDraft(null)
        } finally {
            applying.current = false
            setConfirming(false)
        }
    }
    function activateOnEnter(event: KeyboardEvent<HTMLButtonElement>, key: string) {
        if (event.key !== 'Enter' || !onActivate) return
        event.preventDefault()
        if (!event.repeat) onActivate(key, event.currentTarget)
    }

    const first = deleteRows?.[0]
    const message =
        deleteRows?.length === 1 && first
            ? deletionScope === 'dates'
                ? `Удалить ВСЕ спектры за ${first.label}`
                : `Удалить ${first.label}${first.detail ? ` за ${first.detail}` : ''} ?`
            : 'Удалить ВСЕ выделенные спектры'

    return (
        <>
            <ul aria-label={name} className={cn('overflow-auto bg-white py-1', className)}>
                {rows.map(({key, label, detail, action}) => {
                    const checked = selection.keys.has(key)
                    const accessibleLabel = detail ? `${label} · ${detail}` : label
                    const row = (
                        <li
                            key={key}
                            className={cn(
                                'flex min-h-6 select-none items-center gap-2',
                                showCheckbox && 'px-2',
                                checked && 'bg-blue-20',
                                !disabled && (checked ? 'hover:bg-blue-20' : 'hover:bg-accent-10'),
                            )}
                        >
                            {showCheckbox && (
                                <Checkbox
                                    aria-label={accessibleLabel}
                                    aria-keyshortcuts={onActivate ? 'Enter' : undefined}
                                    checked={checked}
                                    disabled={disabled}
                                    onClick={(event) => selection.select(key, event, true)}
                                    onKeyDown={(event) => activateOnEnter(event, key)}
                                />
                            )}
                            <Button
                                type="button"
                                tabIndex={showCheckbox ? -1 : undefined}
                                aria-label={showCheckbox ? undefined : accessibleLabel}
                                aria-keyshortcuts={onActivate ? 'Enter' : undefined}
                                aria-pressed={showCheckbox ? undefined : checked}
                                disabled={disabled}
                                variant="ghost"
                                size="xs"
                                title={showCheckbox ? detail : accessibleLabel}
                                className={cn(
                                    'h-auto min-h-6 min-w-0 flex-1 justify-start gap-0 rounded-none px-0 text-left text-base leading-[21px] font-normal hover:bg-transparent hover:text-inherit',
                                    showCheckbox && 'py-0.5 wrap-anywhere whitespace-normal',
                                )}
                                onClick={(event) => selection.select(key, event)}
                                onDoubleClick={(event) => onActivate?.(key, event.currentTarget)}
                                onKeyDown={(event) => activateOnEnter(event, key)}
                            >
                                <span className={showCheckbox ? undefined : 'truncate'}>
                                    {label}
                                </span>
                            </Button>
                            {action}
                        </li>
                    )
                    if (!deletionScope) return row
                    return (
                        <ContextMenu key={key}>
                            <ContextMenuTrigger
                                asChild
                                onKeyDown={(event) => {
                                    if (
                                        event.key !== 'ContextMenu' &&
                                        !(event.shiftKey && event.key === 'F10')
                                    )
                                        return
                                    event.preventDefault()
                                    const rect = event.currentTarget.getBoundingClientRect()
                                    event.currentTarget.dispatchEvent(
                                        new MouseEvent('contextmenu', {
                                            bubbles: true,
                                            cancelable: true,
                                            button: 2,
                                            clientX: rect.left,
                                            clientY: rect.bottom,
                                        }),
                                    )
                                }}
                                onContextMenu={(event) => {
                                    menuTrigger.current =
                                        event.target === event.currentTarget &&
                                        document.activeElement instanceof HTMLElement &&
                                        event.currentTarget.contains(document.activeElement)
                                            ? document.activeElement
                                            : event.target instanceof Element
                                              ? (event.target.closest('button') ??
                                                event.currentTarget.querySelector('button'))
                                              : null
                                    const selectedKeys = checked ? selection.keys : new Set([key])
                                    menuRows.current = rows.filter((item) =>
                                        selectedKeys.has(item.key),
                                    )
                                    if (!checked) selection.selectSingle(key)
                                }}
                            >
                                {row}
                            </ContextMenuTrigger>
                            <ContextMenuContent>
                                <ContextMenuItem onSelect={() => void prepareDelete()}>
                                    Удалить
                                </ContextMenuItem>
                            </ContextMenuContent>
                        </ContextMenu>
                    )
                })}
                {rows.length === 0 && empty && <li>{empty}</li>}
            </ul>
            {deletionScope && (
                <Dialog
                    open={deleteRows !== null}
                    onOpenChange={(open) => {
                        if (!open && !applying.current && !deletion?.busy) {
                            requestId.current++
                            setPreparing(false)
                            setDeleteRows(null)
                            setDeleteDraft(null)
                        }
                    }}
                >
                    <DialogContent
                        onCloseAutoFocus={(event) => {
                            if (!menuTrigger.current?.isConnected) return
                            event.preventDefault()
                            menuTrigger.current.focus()
                        }}
                    >
                        <DialogTitle>Удалить</DialogTitle>
                        <DialogDescription>{message}</DialogDescription>
                        {deleteDraft?.selection.scope === 'dates' &&
                            deleteDraft.plan.affectedPeriods && (
                                <ul>
                                    {deleteDraft.plan.affectedPeriods.map(({ts}) => (
                                        <li key={ts}>
                                            {describeAcousticPeriod({
                                                source: 'archive',
                                                ts,
                                                objectIdKnown: false,
                                                objectId: null,
                                            })}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        <DialogFooter>
                            <Button
                                disabled={
                                    !deletion?.ready ||
                                    !deleteDraft ||
                                    preparing ||
                                    confirming ||
                                    deletion.busy
                                }
                                onClick={() => void confirmDelete()}
                            >
                                Да
                            </Button>
                            <Button
                                variant="outline"
                                disabled={confirming || deletion?.busy}
                                onClick={() => {
                                    if (applying.current) return
                                    requestId.current++
                                    setPreparing(false)
                                    setDeleteDraft(null)
                                    setDeleteRows(null)
                                }}
                            >
                                Нет
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            )}
        </>
    )
}
