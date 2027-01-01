import {Trash2} from 'lucide-react'
import {useRef, useState} from 'react'

import {blockTypeValue} from '@/entities/aggregate'
import {createUuid} from '@/shared/lib/uuid'
import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogTitle, DialogDescription} from '@/shared/ui/dialog'
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {AggregateEditorState} from '../../hooks/useAggregateEditor'
import {useNestedForm, type NestedFormOptions} from '../../hooks/useNestedForm'
import type {NestedKind} from '../../model/nested-form'
import {bearingLabel, duplicateBearingNames} from '../../utils/bearing-model'
import {applyBearing, removeBearing} from '../../utils/bearing-positions'
import {bearingFulcrumId, nestedItems, supplementName} from '../../utils/nested-elements'
import {applySupplement} from '../../utils/supplement'
import type {DraftItem} from '../../utils/utils'
import {referenceValue, textValue} from '../../utils/utils'
import {BearingFields} from './BearingFields'
import {SupplementFields} from './SupplementFields'

export function NestedElements({
    editor,
    parent,
    kind,
}: {
    editor: AggregateEditorState
    parent: string
    kind: NestedKind
}) {
    const [editing, setEditing] = useState<DraftItem | null>(null)
    const [deleting, setDeleting] = useState<DraftItem | null>(null)
    const source: unknown[] = Array.isArray(editor.draft[kind]) ? editor.draft[kind] : []
    const rows = nestedItems(source)
    const link = kind === 'supplements' ? 'shaft' : 'fulcrum'
    const linked = rows.filter(
        (row) =>
            (kind === 'bearings' ? bearingFulcrumId(row) : referenceValue(row.shaft)) === parent,
    )
    const add = () =>
        setEditing({
            id: createUuid(),
            [link]: parent,
            ...(kind === 'supplements'
                ? {
                      type: 'wheel',
                      kind: 'unknown',
                      nblades: '1',
                      npoles: '0',
                      nlamels: '0',
                      nsticks: '0',
                      count: '0',
                  }
                : {kind: 'rolling', cid: '_ALL', ciid: ''}),
        })
    const duplicateNames = kind === 'bearings' ? duplicateBearingNames(linked) : undefined
    const name = (item: DraftItem) =>
        kind === 'supplements'
            ? supplementName(item)
            : bearingLabel(
                  textValue(item.name) || textValue(item.bearingSearchName) || 'Подшипник',
                  item,
                  item.catalogItemId,
                  duplicateNames?.has(textValue(item.name)),
              )
    return (
        <section className="space-y-2 border-t pt-3">
            {kind === 'supplements' && <h3 className="font-semibold">Довески</h3>}
            {linked.map((row) => (
                <div
                    key={row.id}
                    className={`flex items-center gap-2 rounded border ${kind === 'bearings' ? 'px-2 py-0.5' : 'p-2'}`}
                >
                    <Button
                        variant="ghost"
                        size={kind === 'bearings' ? 'sm' : 'default'}
                        onClick={() => setEditing(row)}
                    >
                        {name(row)}
                    </Button>
                    <Button
                        variant="ghost"
                        size={kind === 'bearings' ? 'icon-sm' : 'icon'}
                        aria-label={`Удалить ${name(row)}`}
                        onClick={() => setDeleting(row)}
                    >
                        <Trash2 className="size-4" />
                    </Button>
                </div>
            ))}
            {kind === 'bearings' && linked.length === 0 && (
                <p className="text-muted-foreground text-sm">Нет подшипников</p>
            )}
            <Button variant="outline" onClick={add}>
                {kind === 'supplements' ? 'Добавить довесок' : 'Добавить подшипник'}
            </Button>
            <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
                <DialogContent>
                    <DialogTitle>
                        {kind === 'supplements' ? 'Удаление довеска' : 'Удаление подшипника'}
                    </DialogTitle>
                    <DialogDescription className="wrap-break-word">
                        Удалить {deleting && name(deleting)}?
                    </DialogDescription>
                    <div className="flex flex-wrap justify-end gap-2">
                        <Button variant="outline" onClick={() => setDeleting(null)}>
                            Отмена удаления
                        </Button>
                        <Button
                            onClick={() => {
                                editor.change({
                                    ...editor.draft,
                                    [kind]:
                                        kind === 'bearings' && deleting
                                            ? removeBearing(source, linked, deleting)
                                            : source.filter((r) => r !== deleting),
                                })
                                setDeleting(null)
                            }}
                        >
                            Удалить
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
            {editing && (
                <NestedDialog
                    setNestedOpen={editor.setNestedOpen}
                    key={editing.id}
                    item={editing}
                    existing={linked.some((r) => r.id === editing.id)}
                    blockType={blockTypeValue(editor.block?.type)}
                    kind={kind}
                    close={() => setEditing(null)}
                    apply={(item) => {
                        const next =
                            kind === 'bearings'
                                ? {...editor.draft, bearings: applyBearing(source, linked, item)}
                                : applySupplement(
                                      editor.draft,
                                      editor.block,
                                      source,
                                      item,
                                      linked.find((row) => row.id === item.id),
                                  )
                        editor.change(next, kind === 'supplements' ? parent : undefined)
                        setEditing(null)
                    }}
                />
            )}
        </section>
    )
}

function NestedDialog({
    existing,
    close,
    ...options
}: NestedFormOptions & {existing: boolean; close: () => void}) {
    const searchRef = useRef<HTMLInputElement>(null)
    const {kind} = options
    const {current, change, error, submit} = useNestedForm(options)
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) close()
            }}
        >
            <DialogContent
                onOpenAutoFocus={(event) => {
                    if (!searchRef.current) return
                    event.preventDefault()
                    searchRef.current.focus()
                }}
                className={
                    kind === 'supplements'
                        ? 'flex max-h-[85vh] flex-col overflow-hidden sm:max-w-md'
                        : 'flex max-h-[85vh] flex-col overflow-hidden sm:max-w-4xl'
                }
            >
                <DialogTitle>
                    {kind === 'supplements' ? 'Управление довесками' : 'Управление подшипниками'}
                </DialogTitle>
                <ScrollArea
                    orientation="vertical"
                    className="min-h-0"
                    contentClassName="grid min-w-0 gap-4"
                >
                    <DialogDescription className={kind === 'bearings' ? 'sr-only' : undefined}>
                        {kind === 'bearings'
                            ? 'Выбор и параметры подшипника.'
                            : 'Изменения войдут в конфигурацию при сохранении агрегата.'}
                    </DialogDescription>
                    {kind === 'supplements' ? (
                        <>
                            <h3 className="text-base font-bold">{supplementName(current)}</h3>
                            <SupplementFields existing={existing} item={current} change={change} />
                        </>
                    ) : (
                        <BearingFields searchRef={searchRef} item={current} change={change} />
                    )}
                    {error && <p role="alert">{error}</p>}
                    <div className="flex justify-end gap-2">
                        <Button variant="outline" onClick={close}>
                            Закрыть
                        </Button>
                        <Button onClick={submit}>Применить</Button>
                    </div>
                </ScrollArea>
            </DialogContent>
        </Dialog>
    )
}
