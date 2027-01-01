import {CircleAlert, GripVertical, Pencil, Trash2} from 'lucide-react'
import {useEffect, useRef, useState} from 'react'
import {useSearchParams} from 'react-router'

import {createUuid} from '@/shared/lib/uuid'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'
import {Textarea} from '@/shared/ui/textarea'
import {Tooltip, TooltipContent, TooltipProvider, TooltipTrigger} from '@/shared/ui/tooltip'

import type {AggregateEditorState} from '../../hooks/useAggregateEditor'
import {useDefectGroup} from '../../hooks/useDefectGroup'
import {useDefectSnapshots} from '../../hooks/useDefectSnapshots'
import {defectFulcrumIds as links, defectFulcrumPatch} from '../../utils/defect-fulcrums'
import {nestedItems} from '../../utils/nested-elements'
import {defectCatalogId} from '../../utils/processor-fulcrum-count'
import {itemBlock, referenceValue, textValue, type DraftItem} from '../../utils/utils'
import {DraftField} from '../common/DraftField'
import {BulkDefectFulcrums} from './BulkDefectFulcrums'
import {insertDefects, moveDefect} from './defect-order'
import {ProcessorDialog} from './ProcessorDialog'

export function BlockDefects({editor}: {editor: AggregateEditorState}) {
    const [params, setParams] = useSearchParams()
    const {block, revision, tab, warnOnDefectLeave} = editor
    const [processor, setProcessor] = useState<
        {mode: 'add'} | {mode: 'replace'; defectId: string} | null
    >(null)
    const [deleting, setDeleting] = useState<DraftItem | null>(null)
    const dragging = useRef<string | null>(null)
    const [dropTarget, setDropTarget] = useState<{id: string; after: boolean} | null>(null)
    const activeDefect = useRef<{item: DraftItem; blockId?: string} | null>(null)
    const source: unknown[] = Array.isArray(editor.draft.possible_defects)
        ? editor.draft.possible_defects
        : []
    const rows = nestedItems(source)
    const fulcrumNumber = (id: string) => {
        const fulcrum = editor.draft.fulcrums.find((f) => f.id === id)
        const number = textValue(fulcrum?.number) || id
        return fulcrum && number.startsWith('f') ? number.slice(1) : number
    }
    const items = rows.filter((r) =>
        r.block
            ? r.block === editor.block?.id
            : links(r).some((id) =>
                  editor.draft.fulcrums.some(
                      (f) => f.id === String(id) && itemBlock(editor.draft, f) === editor.block?.id,
                  ),
              ),
    )
    const selected = items.find((r) => r.id === params.get('dbDefect'))
    const snapshots = useDefectSnapshots(selected, editor.draft.fulcrums, revision)
    const processorDefect =
        processor?.mode === 'replace'
            ? rows.find((item) => item.id === processor.defectId)
            : undefined
    useEffect(() => {
        activeDefect.current = null
    }, [revision])
    useEffect(() => {
        const previous = activeDefect.current
        const current = tab === 'defects' ? selected : undefined
        activeDefect.current = current ? {item: current, blockId: block?.id} : null
        if (
            previous &&
            (previous.item.id !== current?.id || previous.blockId !== block?.id) &&
            rows.some((item) => item.id === previous.item.id)
        ) {
            void warnOnDefectLeave(previous.item)
        }
    }, [block?.id, revision, rows, selected, tab, warnOnDefectLeave])
    const select = (id: string | undefined) => {
        if (selected?.id === id) return
        const item = id ? items.find((row) => row.id === id) : undefined
        if (item && !item.nativeAssignmentRemoved)
            editor.captureAssignmentVersion(defectCatalogId(item.diag_state_id))
        if (selected) snapshots.forget(selected.id)
        setParams((current) => {
            const next = new URLSearchParams(current)
            if (id === undefined) next.delete('dbDefect')
            else next.set('dbDefect', id)
            return next
        })
    }
    const {groupIds, clearGroup, selectRow} = useDefectGroup(
        `${editor.draft.id}:${block?.id}:${tab}:${revision}`,
        items.map((item) => item.id),
        selected?.id,
        select,
    )
    const groupItems = groupIds ? items.filter((item) => groupIds.includes(item.id)) : []
    const isSelected = (id: string) => groupIds?.includes(id) ?? selected?.id === id
    const applyGroup = (ids: string[]) => {
        const replacements = new Map<unknown, DraftItem>(
            groupItems.map((item) => [
                item,
                {
                    ...item,
                    ...defectFulcrumPatch(item, ids, fulcrumNumber, editor.baseline.fulcrums),
                },
            ]),
        )
        editor.change({
            ...editor.draft,
            possible_defects: source.map((item) => replacements.get(item) ?? item),
        })
        const updated = [...replacements.values()]
        for (const item of updated) snapshots.forget(item.id)
        if (activeDefect.current && replacements.has(activeDefect.current.item))
            activeDefect.current = null
        clearGroup()
        select(undefined)
        void editor.warnOnDefects(updated)
    }
    const cancelSelected = () => {
        const previous = selected && snapshots.restore(selected.id)
        if (selected && previous !== undefined) {
            editor.change({
                ...editor.draft,
                possible_defects: previous
                    ? source.map((item) => (item === selected ? previous : item))
                    : source.filter((item) => item !== selected),
            })
        }
        activeDefect.current = null
        if (selected) snapshots.forget(selected.id)
        setParams((current) => {
            const next = new URLSearchParams(current)
            next.delete('dbDefect')
            return next
        })
    }
    const replace = (item: DraftItem, next: DraftItem) =>
        editor.change({
            ...editor.draft,
            possible_defects: source.map((r) => (r === item ? next : r)),
        })
    const patch = (item: DraftItem, change: Record<string, unknown>) =>
        replace(item, {...item, ...change})
    const toggle = (id: string) => {
        if (!selected) return
        const current = links(selected)
        const next = current.includes(id) ? current.filter((v) => v !== id) : [...current, id]
        patch(selected, {
            ...defectFulcrumPatch(selected, next, fulcrumNumber, editor.baseline.fulcrums),
            ...(next.length === 0 && !selected.block && editor.block?.id
                ? {block: editor.block.id}
                : {}),
        })
    }
    return (
        <section className="flex flex-col items-start gap-2">
            <div className="flex w-full flex-col gap-2 lg:flex-row">
                <div className="flex min-w-0 flex-col items-start gap-0.5 lg:w-125 lg:shrink-0">
                    <div className="flex items-center gap-1">
                        <h3 className="text-[13px] font-medium text-[#333]">Дефекты</h3>
                        {items.length > 1 && (
                            <TooltipProvider delayDuration={300}>
                                <Tooltip>
                                    <TooltipTrigger asChild>
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label="Как выделить несколько дефектов"
                                            className="text-accent-80"
                                        >
                                            <CircleAlert className="size-[1.6rem]" />
                                        </Button>
                                    </TooltipTrigger>
                                    <TooltipContent
                                        side="bottom"
                                        align="start"
                                        sideOffset={8}
                                        className="max-w-sm p-4 text-sm leading-relaxed"
                                    >
                                        <p>Ctrl + щелчок — добавить или снять выделение строки.</p>
                                        <p>Shift + щелчок — выделить диапазон строк.</p>
                                    </TooltipContent>
                                </Tooltip>
                            </TooltipProvider>
                        )}
                    </div>
                    {!items.length && (
                        <p className="text-muted-foreground text-sm">
                            Для блока нет заданных дефектов.
                        </p>
                    )}
                    <TooltipProvider>
                        <div className="flex max-h-75 w-full flex-col gap-0.5 overflow-y-auto rounded-sm border border-gray-200 bg-white">
                            {items.map((item) => (
                                <div
                                    key={item.id}
                                    onDragOver={(event) => {
                                        if (!dragging.current || dragging.current === item.id)
                                            return
                                        event.preventDefault()
                                        const rect = event.currentTarget.getBoundingClientRect()
                                        setDropTarget({
                                            id: item.id,
                                            after: event.clientY > rect.top + rect.height / 2,
                                        })
                                    }}
                                    onDrop={(event) => {
                                        event.preventDefault()
                                        if (dragging.current && dropTarget?.id === item.id)
                                            editor.change({
                                                ...editor.draft,
                                                possible_defects: moveDefect(
                                                    source,
                                                    dragging.current,
                                                    item.id,
                                                    dropTarget.after,
                                                ),
                                            })
                                        dragging.current = null
                                        setDropTarget(null)
                                    }}
                                    className={`flex items-center gap-2 border-b border-gray-100 px-3 py-2 last:border-b-0 ${isSelected(item.id) ? 'bg-blue-20 hover:bg-blue-20' : 'hover:bg-accent-10'} ${dropTarget?.id === item.id ? (dropTarget.after ? 'shadow-[inset_0_-3px_0_#007fff]' : 'shadow-[inset_0_3px_0_#007fff]') : ''}`}
                                >
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className={`size-6 shrink-0 cursor-grab hover:bg-transparent hover:text-inherit ${dropTarget?.id === item.id ? 'text-blue-500' : ''}`}
                                        aria-label={`Переместить дефект ${textValue(item.name)}`}
                                        draggable
                                        onDragStart={(event) => {
                                            dragging.current = item.id
                                            event.dataTransfer.effectAllowed = 'move'
                                            event.dataTransfer.setData('text/plain', item.id)
                                        }}
                                        onDragEnd={() => {
                                            dragging.current = null
                                            setDropTarget(null)
                                        }}
                                        onKeyDown={(event) => {
                                            if (
                                                event.key !== 'ArrowUp' &&
                                                event.key !== 'ArrowDown'
                                            )
                                                return
                                            event.preventDefault()
                                            const index = items.findIndex(
                                                (row) => row.id === item.id,
                                            )
                                            const target =
                                                items[index + (event.key === 'ArrowUp' ? -1 : 1)]
                                            if (target)
                                                editor.change({
                                                    ...editor.draft,
                                                    possible_defects: moveDefect(
                                                        source,
                                                        item.id,
                                                        target.id,
                                                        event.key === 'ArrowDown',
                                                    ),
                                                })
                                        }}
                                    >
                                        <GripVertical className="size-4" />
                                    </Button>
                                    <Checkbox
                                        aria-label={`Активный дефект ${textValue(item.name)}`}
                                        className="data-[state=checked]:border-[#007fff] data-[state=checked]:bg-[#007fff] data-[state=checked]:text-white"
                                        checked={item.is_active == null || item.is_active === true}
                                        onCheckedChange={(v) =>
                                            patch(item, {is_active: v === true})
                                        }
                                    />
                                    <Tooltip>
                                        <TooltipTrigger asChild>
                                            <Button
                                                className="h-auto min-w-0 flex-1 justify-start rounded-none p-0 text-left text-[13px] font-normal hover:bg-transparent hover:text-inherit"
                                                variant="ghost"
                                                aria-pressed={isSelected(item.id)}
                                                onMouseDown={(event) => {
                                                    if (event.shiftKey) event.preventDefault()
                                                }}
                                                onClick={(event) =>
                                                    selectRow(
                                                        item.id,
                                                        event.ctrlKey,
                                                        event.shiftKey,
                                                    )
                                                }
                                            >
                                                <span className="truncate">
                                                    {textValue(item.name) || 'Дефект'}
                                                </span>
                                            </Button>
                                        </TooltipTrigger>
                                        {links(item).length > 0 && (
                                            <TooltipContent
                                                side="top"
                                                align="start"
                                                sideOffset={-6}
                                                className="whitespace-nowrap [&_svg]:hidden"
                                            >
                                                Опоры: {links(item).map(fulcrumNumber).join(', ')}
                                            </TooltipContent>
                                        )}
                                    </Tooltip>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="size-5 shrink-0 hover:bg-transparent hover:text-inherit"
                                        aria-label={`Сменить процессор: ${textValue(item.name) || 'Дефект'}`}
                                        title="Сменить правило расчёта"
                                        onClick={() =>
                                            setProcessor({mode: 'replace', defectId: item.id})
                                        }
                                    >
                                        <Pencil className="size-4" />
                                    </Button>
                                    <Button
                                        variant="ghost"
                                        size="icon"
                                        className="size-5 shrink-0 hover:bg-transparent hover:text-inherit"
                                        aria-label={`Удалить дефект ${textValue(item.name)}`}
                                        onClick={() => setDeleting(item)}
                                    >
                                        <Trash2 className="size-4" />
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </TooltipProvider>
                    <Button
                        className="mt-1.5 h-auto w-fit rounded bg-[#004c99] px-6 py-2 text-base font-normal text-white hover:bg-[#004c99]"
                        onClick={() => setProcessor({mode: 'add'})}
                    >
                        Добавить дефект
                    </Button>
                </div>
                {groupItems.length > 1 ? (
                    <BulkDefectFulcrums
                        key={JSON.stringify(groupItems.map((item) => item.id))}
                        editor={editor}
                        defects={groupItems}
                        apply={applyGroup}
                    />
                ) : (
                    selected && (
                        <fieldset className="flex w-full flex-col gap-2 lg:w-112.5 lg:shrink-0 lg:px-4">
                            <label
                                htmlFor="defect-name"
                                className="flex flex-col gap-0.5 text-[13px] font-medium text-[#333]"
                            >
                                Название дефекта
                                <Textarea
                                    id="defect-name"
                                    rows={2}
                                    value={textValue(selected.name)}
                                    onChange={(event) =>
                                        patch(selected, {name: event.target.value})
                                    }
                                    className="min-h-16 resize-none rounded-lg border-gray-200 bg-white p-2 text-base font-normal text-[#36465e] shadow-none md:text-base"
                                />
                            </label>
                            <div className="flex gap-2">
                                <h3 className="w-1/5 shrink-0 text-base font-semibold">Опоры</h3>
                                <div className="flex max-h-50 min-w-0 flex-1 flex-col gap-0.5 overflow-y-auto rounded-sm border border-gray-200 bg-white">
                                    {!editor.draft.fulcrums.length && (
                                        <p className="px-3 py-2 text-[13px] text-[#666]">
                                            Опоры не найдены
                                        </p>
                                    )}
                                    {editor.draft.fulcrums.map((f) => (
                                        <label
                                            key={f.id}
                                            className={`flex cursor-pointer items-center gap-2 border-b border-gray-100 px-1 py-1 select-none last:border-b-0 hover:bg-gray-50 has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-[#004c99] ${links(selected).includes(f.id) ? 'bg-[#e6f2ff]' : ''}`}
                                        >
                                            <Checkbox
                                                aria-label={`Опора ${textValue(f.number) || f.id}`}
                                                checked={links(selected).map(String).includes(f.id)}
                                                onCheckedChange={() => toggle(f.id)}
                                                className="sr-only"
                                            />
                                            <span
                                                aria-hidden="true"
                                                className={`inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${links(selected).includes(f.id) ? 'bg-[#004c99] text-white' : ''}`}
                                            >
                                                {links(selected).includes(f.id)
                                                    ? links(selected).indexOf(f.id) + 1
                                                    : ''}
                                            </span>
                                            <span className="min-w-0 flex-1 truncate text-[13px]">
                                                {`Опора ${textValue(f.number) || f.id}: ${(() => {
                                                    const shaft = editor.draft.shafts.find(
                                                        (s) => s.id === referenceValue(f.shaft),
                                                    )
                                                    return shaft
                                                        ? `вал ${textValue(shaft.number) || shaft.id}`
                                                        : 'вал не назначен'
                                                })()}`}
                                            </span>
                                        </label>
                                    ))}
                                </div>
                            </div>
                            <div className="[&_p]:text-base [&_p]:font-semibold">
                                <DraftField
                                    label="Номер целевого элемента"
                                    value={selected.number ?? '1'}
                                    onChange={(number) => patch(selected, {number})}
                                    inputMode="numeric"
                                    numberStep={1}
                                    horizontal
                                />
                            </div>
                            <div className="flex justify-end">
                                <Button
                                    variant="outline"
                                    className="h-auto rounded border-2 border-[#004c99] bg-white px-4 py-2 text-sm font-normal text-[#004c99] hover:bg-white hover:text-[#004c99]"
                                    aria-label="Отмена дефекта"
                                    onClick={cancelSelected}
                                >
                                    Отмена
                                </Button>
                            </div>
                        </fieldset>
                    )
                )}
            </div>
            <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
                <DialogContent>
                    <DialogTitle>Удаление дефекта</DialogTitle>
                    <DialogDescription>
                        Удалить дефект {textValue(deleting?.name)}?
                    </DialogDescription>
                    <div className="flex justify-end gap-2">
                        <Button variant="outline" onClick={() => setDeleting(null)}>
                            Отмена удаления
                        </Button>
                        <Button
                            onClick={() => {
                                clearGroup()
                                editor.change({
                                    ...editor.draft,
                                    possible_defects: source.filter((r) => r !== deleting),
                                })
                                setDeleting(null)
                            }}
                        >
                            Удалить
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
            {processor && (
                <ProcessorDialog
                    mode={processor.mode}
                    selectedId={defectCatalogId(processorDefect?.diag_state_id)}
                    sourceId={defectCatalogId(
                        processorDefect?.selectedProcessorSourceId ??
                            processorDefect?.processorSourceId,
                    )}
                    close={() => setProcessor(null)}
                    apply={(choices) => {
                        editor.captureAssignmentVersion(
                            choices[0]?.catalogItemId,
                            choices[0]?.version,
                        )
                        clearGroup()
                        if (processor.mode === 'replace') {
                            if (!processorDefect || choices.length !== 1) return
                            const ids = links(processorDefect)
                            const base = choices[0]!.name
                            const {diag_state_id: _card, ...rest} = processorDefect
                            replace(processorDefect, {
                                ...rest,
                                ...(choices[0]!.catalogItemId
                                    ? {diag_state_id: choices[0]!.catalogItemId}
                                    : {}),
                                selectedProcessorSourceId: choices[0]!.sourceId,
                                name:
                                    ids.length === 1
                                        ? `${base} на опоре ${fulcrumNumber(ids[0]!)}`
                                        : base,
                            })
                        } else {
                            const added = choices.map((c) => ({
                                id: createUuid(),
                                name: c.name,
                                ...(c.catalogItemId ? {diag_state_id: c.catalogItemId} : {}),
                                selectedProcessorSourceId: c.sourceId,
                                fulcrumIds: [],
                                number: '1',
                                is_active: true,
                                block: editor.block?.id,
                            }))
                            editor.change({
                                ...editor.draft,
                                possible_defects: insertDefects(source, added, selected?.id),
                            })
                            for (const item of added) snapshots.markNew(item.id)
                            if (added[0]) select(added[0].id)
                        }
                        setProcessor(null)
                    }}
                />
            )}
        </section>
    )
}
