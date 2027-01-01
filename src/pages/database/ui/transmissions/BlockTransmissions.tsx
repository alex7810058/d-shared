import {Check, Trash2, X} from 'lucide-react'
import {useEffect, useRef, useState} from 'react'

import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'

import type {AggregateEditorState} from '../../hooks/useAggregateEditor'
import {restoreTransmissionCard} from '../../utils/draft-patch-item'
import {referenceValue, textValue, transmissionRatio, type DraftItem} from '../../utils/utils'
import {DraftField} from '../common/DraftField'

export function BlockTransmissions({editor}: {editor: AggregateEditorState}) {
    const [initialIds] = useState(() => new Set(editor.draft.transmissions.map((t) => t.id)))
    return (
        <section className="max-w-2xl space-y-3">
            {editor.draft.transmissions
                .filter((t) => t.id !== '__fp__')
                .map((item) => (
                    <TransmissionCard
                        key={item.id}
                        editor={editor}
                        item={item}
                        initiallyOpen={!initialIds.has(item.id)}
                    />
                ))}
            <Button onClick={() => editor.add('transmissions')}>Добавить</Button>
        </section>
    )
}

function TransmissionCard({
    editor,
    item,
    initiallyOpen,
}: {
    editor: AggregateEditorState
    item: DraftItem
    initiallyOpen: boolean
}) {
    const [snapshot, setSnapshot] = useState<DraftItem | null>(
        initiallyOpen ? structuredClone(item) : null,
    )
    const [deleting, setDeleting] = useState(false)
    const [unconfirmed, setUnconfirmed] = useState(initiallyOpen)
    const savedRevision = useRef(editor.saveRevision)
    useEffect(() => {
        if (savedRevision.current === editor.saveRevision) return
        savedRevision.current = editor.saveRevision
        // oxlint-disable-next-line react/set-state-in-effect
        setSnapshot((current) => (current ? structuredClone(item) : null))
        setUnconfirmed(false)
    }, [editor.saveRevision, item])
    const name = textValue(item.name) || 'Передача'
    const shaftName = (value: unknown) => {
        const shaft = editor.draft.shafts.find((s) => s.id === referenceValue(value))
        return shaft
            ? `${textValue(shaft.number)}: ${textValue(shaft.name) || `Вал ${textValue(shaft.number)}`}`
            : '?'
    }
    return (
        <section
            hidden={item.block !== editor.block?.id}
            aria-label={`передачи ${item.id}`}
            className={`rounded p-1.5 ${snapshot ? 'bg-muted/30' : 'bg-muted/30 hover:bg-accent'}`}
        >
            <div
                className={
                    snapshot
                        ? 'flex items-center justify-between gap-2'
                        : 'relative -mx-1.5 -mt-1.5 mb-1 flex items-center justify-between gap-2 rounded p-1.5'
                }
            >
                {snapshot ? (
                    <h4 className="text-base font-bold">{name}</h4>
                ) : (
                    <Button
                        variant="ghost"
                        className="h-auto min-w-0 flex-1 justify-start p-0 text-base font-bold after:absolute after:inset-0 hover:bg-transparent"
                        aria-label={`Редактировать передачу ${name}`}
                        onClick={() => setSnapshot(structuredClone(item))}
                    >
                        {name}
                    </Button>
                )}
                <div className="relative z-10 flex gap-2">
                    {snapshot ? (
                        <>
                            <Button
                                size="icon"
                                variant="ghost"
                                aria-label="Подтвердить передачу"
                                onClick={() => {
                                    setUnconfirmed(false)
                                    setSnapshot(null)
                                }}
                            >
                                <Check className="size-4" />
                            </Button>
                            <Button
                                size="icon"
                                variant="ghost"
                                aria-label="Отменить правки передачи"
                                onClick={() => {
                                    if (unconfirmed) {
                                        editor.remove('transmissions', item.id)
                                        return
                                    }
                                    editor.change({
                                        ...editor.draft,
                                        transmissions: editor.draft.transmissions.map((t) =>
                                            t.id === item.id
                                                ? restoreTransmissionCard(t, snapshot)
                                                : t,
                                        ),
                                    })
                                    setSnapshot(null)
                                }}
                            >
                                <X className="size-4" />
                            </Button>
                        </>
                    ) : (
                        <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`Удалить передачу ${item.id}`}
                            onClick={() => setDeleting(true)}
                        >
                            <Trash2 className="size-4" />
                        </Button>
                    )}
                </div>
            </div>
            <Dialog open={deleting} onOpenChange={setDeleting}>
                <DialogContent>
                    <DialogTitle>Удаление передачи</DialogTitle>
                    <DialogDescription>Удалить передачу {name}?</DialogDescription>
                    <div className="flex justify-end gap-2">
                        <Button variant="outline" onClick={() => setDeleting(false)}>
                            Отмена удаления
                        </Button>
                        <Button
                            onClick={() => {
                                editor.remove('transmissions', item.id)
                                setDeleting(false)
                            }}
                        >
                            Удалить
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
            {!snapshot && (
                <p className="text-muted-foreground text-xs">
                    {shaftName(item.master)} → {shaftName(item.slave)}
                </p>
            )}
            {snapshot && <TransmissionProperties editor={editor} item={item} />}
        </section>
    )
}

export function TransmissionProperties({
    editor,
    item,
}: {
    editor: AggregateEditorState
    item: DraftItem
}) {
    const change = (key: string, value: unknown) =>
        editor.field('transmissions', item.id, key, value)
    return (
        <div className="mt-3 space-y-3">
            <DraftField
                horizontal
                label="Тип"
                ariaLabel={`Тип передачи ${item.id}`}
                value={item.type}
                onChange={(value) => change('type', value)}
                options={[
                    {value: 'gear', label: 'Зубчатая'},
                    {value: 'belt', label: 'Ременная'},
                    {value: 'sleeve', label: 'Муфта'},
                ]}
            />
            {item.type !== 'sleeve' && (
                <DraftField
                    horizontal
                    label="Передаточное отношение"
                    ariaLabel={`Способ задания отношения ${item.id}`}
                    value={referenceValue(item.transmissionRatio)}
                    onChange={(value) => change('transmissionRatio', value)}
                    options={[
                        {
                            value: 'direct',
                            label: 'Задается непосредственно',
                        },
                        {
                            value: 'by_teeth',
                            label:
                                item.type === 'belt'
                                    ? 'Задается диаметрами шкивов'
                                    : 'Задается числом зубьев',
                        },
                    ]}
                />
            )}
            <DraftField
                horizontal
                label={item.type === 'sleeve' ? 'Передаточное отношение' : ''}
                ariaLabel={`Передаточное отношение ${item.id}`}
                numberStep="any"
                value={transmissionRatio(item)}
                onChange={(value) => change('ratio', value)}
                inputMode="decimal"
                disabled={
                    item.type === 'sleeve' || referenceValue(item.transmissionRatio) !== 'direct'
                }
            />
            {(referenceValue(item.transmissionRatio) === 'by_teeth' || item.type === 'sleeve') && (
                <p className="text-sm font-semibold">Число зубьев / диаметр, мм</p>
            )}
            {(referenceValue(item.transmissionRatio) === 'by_teeth' || item.type === 'sleeve') && (
                <DraftField
                    horizontal
                    label="Ведущий элемент"
                    ariaLabel={`Ведущий элемент ${item.id}`}
                    numberStep={0.1}
                    value={item.drivingElement}
                    onChange={(value) => change('drivingElement', value)}
                    inputMode="decimal"
                />
            )}
            {item.type !== 'sleeve' && referenceValue(item.transmissionRatio) === 'by_teeth' && (
                <DraftField
                    horizontal
                    label="Ведомый элемент"
                    ariaLabel={`Ведомый элемент ${item.id}`}
                    numberStep={0.1}
                    value={item.drivenElement}
                    onChange={(value) => change('drivenElement', value)}
                    inputMode="decimal"
                />
            )}
        </div>
    )
}
