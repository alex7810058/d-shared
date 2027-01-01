import {Check, ChevronDown, Trash2, X} from 'lucide-react'
import {useState} from 'react'

import {Button} from '@/shared/ui/button'
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from '@/shared/ui/collapsible'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@/shared/ui/dialog'

import type {AggregateEditorState} from '../../hooks/useAggregateEditor'
import {useShaftCard} from '../../hooks/useShaftCard'
import {shaftCardOptions} from '../../utils/shaft-card'
import {referenceValue, textValue, type DraftItem} from '../../utils/utils'
import {DraftField} from '../common/DraftField'
import {NestedElements} from '../common/NestedElements'
import {RemovalDescription} from '../common/RemovalDescription'

export function BlockShafts({editor}: {editor: AggregateEditorState}) {
    const [initialIds] = useState(() => new Set(editor.draft.shafts.map((s) => s.id)))
    const rows = editor.draft.shafts.filter((shaft) => shaft.id !== '__fp__')
    return (
        <section className="max-w-lg space-y-2">
            {rows.map((item) => (
                <div key={item.id} hidden={item.block !== editor.block?.id}>
                    <ShaftCard
                        editor={editor}
                        item={item}
                        initiallyOpen={!initialIds.has(item.id)}
                    />
                </div>
            ))}
            <Button onClick={() => editor.add('shafts')}>Добавить вал</Button>
        </section>
    )
}

function ShaftCard({
    editor,
    item,
    initiallyOpen,
}: {
    editor: AggregateEditorState
    item: DraftItem
    initiallyOpen: boolean
}) {
    const card = useShaftCard(editor, item, initiallyOpen)
    const [deleting, setDeleting] = useState(false)
    const name = textValue(item.name) || `Вал ${textValue(item.number)}`
    const options = shaftCardOptions(editor.draft, item)
    return (
        <Dialog open={deleting} onOpenChange={setDeleting}>
            <section aria-label={`вала ${item.id}`} className="bg-muted/30 rounded p-1.5">
                <div
                    className={
                        card.editing
                            ? 'flex items-center justify-between gap-2'
                            : `hover:bg-accent relative -mx-1.5 -mt-1.5 flex items-center justify-between gap-2 rounded p-1.5 ${options.drivenNames.length ? 'mb-1' : '-mb-1.5'}`
                    }
                >
                    {card.editing ? (
                        <h4 className="text-base font-bold">{name}</h4>
                    ) : (
                        <Button
                            className="h-auto min-w-0 flex-1 justify-start p-0 text-left text-base font-bold whitespace-normal after:absolute after:inset-0 hover:bg-transparent"
                            variant="ghost"
                            aria-label={`Редактировать вал ${item.id}`}
                            onClick={card.edit}
                        >
                            {name}
                        </Button>
                    )}
                    {card.editing ? (
                        <div className="flex gap-2">
                            <Button
                                size="icon"
                                variant="ghost"
                                aria-label={`Подтвердить вал ${item.id}`}
                                onClick={card.confirm}
                            >
                                <Check className="size-4" />
                            </Button>
                            <Button
                                size="icon"
                                variant="ghost"
                                aria-label={`Отменить правки вала ${item.id}`}
                                onClick={card.cancel}
                            >
                                <X className="size-4" />
                            </Button>
                        </div>
                    ) : (
                        <DialogTrigger asChild>
                            <Button
                                size="icon"
                                variant="ghost"
                                className="relative z-10"
                                aria-label={`Удалить вал ${item.id}`}
                            >
                                <Trash2 className="size-4" />
                            </Button>
                        </DialogTrigger>
                    )}
                </div>
                {!!options.drivenNames.length && (
                    <p className="text-muted-foreground text-xs">
                        Ведомые валы: {options.drivenNames}
                    </p>
                )}
                {card.editing && <ShaftProperties editor={editor} item={item} />}
                <DialogContent>
                    <DialogTitle>Удаление вала</DialogTitle>
                    <DialogDescription>
                        Удалить «{name}» и все его опоры?
                        {deleting && (
                            <RemovalDescription collection="shafts" editor={editor} id={item.id} />
                        )}
                    </DialogDescription>
                    <div className="flex justify-end gap-2">
                        <Button variant="outline" onClick={() => setDeleting(false)}>
                            Отмена удаления
                        </Button>
                        <Button
                            onClick={() => {
                                editor.remove('shafts', item.id)
                                setDeleting(false)
                            }}
                        >
                            Удалить
                        </Button>
                    </div>
                </DialogContent>
            </section>
        </Dialog>
    )
}

export function ShaftProperties({editor, item}: {editor: AggregateEditorState; item: DraftItem}) {
    const [supplements, setSupplements] = useState(false)
    const change = (key: string, value: unknown) => editor.field('shafts', item.id, key, value)
    const options = shaftCardOptions(editor.draft, item)
    return (
        <div className="mt-3 space-y-3">
            <DraftField
                horizontal
                label="Название"
                ariaLabel={`Название вала ${item.id}`}
                value={item.name}
                onChange={(v) => change('name', v)}
            />
            <DraftField
                horizontal
                label="Ведущий вал"
                ariaLabel={`Ведущий вал ${item.id}`}
                value={referenceValue(item.drivingShaft)}
                onChange={(v) => change('drivingShaft', v || null)}
                options={options.shafts}
            />
            <DraftField
                horizontal
                label="Передача с ведущего вала"
                ariaLabel={`Передача вала ${item.id}`}
                value={referenceValue(item.transmission)}
                onChange={(v) => change('transmission', v || null)}
                options={options.transmissions}
            />
            <DraftField
                horizontal
                label={
                    <>
                        Режим расчёта F<sub>об</sub>
                    </>
                }
                ariaLabel={`Режим расчёта ${item.id}`}
                value={options.calculationMode}
                onChange={(v) => change('calculationMode', v)}
                options={[
                    {value: 'with_supports', label: 'С уточнением на опорах'},
                    {value: 'without_supports', label: 'Без уточнения'},
                    {value: 'with_shafts', label: 'С уточнением на валах'},
                ]}
            />
            <Collapsible open={supplements} onOpenChange={setSupplements}>
                <CollapsibleTrigger asChild>
                    <Button variant="ghost" className="group px-0 font-bold">
                        <ChevronDown className="size-4 group-data-[state=closed]:-rotate-90" />
                        Довески
                    </Button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                    <NestedElements editor={editor} parent={item.id} kind="supplements" />
                </CollapsibleContent>
            </Collapsible>
        </div>
    )
}
