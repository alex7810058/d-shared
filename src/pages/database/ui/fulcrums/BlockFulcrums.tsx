import {Check, ChevronDown, Trash2, X} from 'lucide-react'
import {useContext, useState} from 'react'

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
import {useCardSnapshot} from '../../hooks/useCardSnapshot'
import {SchemeFulcrumContext, useFulcrumClick} from '../../hooks/useSchemeFulcrums'
import {restoreFulcrumCard} from '../../utils/draft-patch-item'
import {syncFulcrumMarkers} from '../../utils/renumber-fulcrums'
import {itemBlock, referenceValue, textValue, type DraftItem} from '../../utils/utils'
import {NestedElements} from '../common/NestedElements'
import {RemovalDescription} from '../common/RemovalDescription'
import {FulcrumFields} from './FulcrumFields'

export function BlockFulcrums({editor}: {editor: AggregateEditorState}) {
    const [initialIds] = useState(() => new Set(editor.draft.fulcrums.map((f) => f.id)))
    return (
        <section className="max-w-lg space-y-2">
            {editor.draft.fulcrums
                .filter((f) => f.id !== '__fp__')
                .map((item) => (
                    <div key={item.id} hidden={itemBlock(editor.draft, item) !== editor.block?.id}>
                        <FulcrumCard
                            editor={editor}
                            item={item}
                            initiallyOpen={!initialIds.has(item.id)}
                        />
                    </div>
                ))}
            <Button onClick={() => editor.add('fulcrums')}>Добавить опору</Button>
        </section>
    )
}

function FulcrumCard({
    editor,
    item,
    initiallyOpen,
}: {
    editor: AggregateEditorState
    item: DraftItem
    initiallyOpen: boolean
}) {
    const {snapshot, added, edit, confirm} = useCardSnapshot(
        editor,
        'fulcrums',
        item,
        initiallyOpen,
    )
    const [deleting, setDeleting] = useState(false)
    const diagnosis = useContext(SchemeFulcrumContext)
    const click = useFulcrumClick(
        snapshot ? undefined : edit,
        diagnosis && (() => diagnosis.show(item.id)),
    )
    const shaft = editor.draft.shafts.find((s) => s.id === referenceValue(item.shaft))
    const rawName = textValue(item.name).trim()
    const name =
        !rawName || /^Опора\s*\d*$/.test(rawName) ? `Опора ${textValue(item.number)}` : rawName
    const title = `${textValue(item.number)}: ${name}`
    return (
        <Dialog open={deleting} onOpenChange={setDeleting}>
            <section aria-label={`опоры ${item.id}`} className="bg-muted/30 rounded p-1.5">
                <div
                    className={
                        snapshot && !diagnosis
                            ? 'relative flex items-center justify-between gap-2'
                            : 'hover:bg-accent-10 relative -m-1.5 flex items-center justify-between gap-2 rounded p-1.5'
                    }
                >
                    {snapshot && !diagnosis ? (
                        <h4 className="text-base font-bold">{title}</h4>
                    ) : (
                        <Button
                            variant="ghost"
                            className="h-auto min-w-0 flex-1 justify-start p-0 text-left text-base font-bold whitespace-normal after:absolute after:inset-0 hover:bg-transparent"
                            aria-label={`Редактировать опору ${item.id}`}
                            {...click}
                        >
                            <span>
                                {title}
                                <span className="text-muted-foreground block text-xs font-normal">
                                    {shaft
                                        ? textValue(shaft.name) || `Вал ${textValue(shaft.number)}`
                                        : 'Не назначена'}
                                </span>
                            </span>
                        </Button>
                    )}
                    <div className="relative z-10 flex gap-2">
                        {snapshot ? (
                            <>
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    className="hover:bg-transparent"
                                    aria-label="Подтвердить опору"
                                    onClick={confirm}
                                >
                                    <Check className="size-4" />
                                </Button>
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    className="hover:bg-transparent"
                                    aria-label="Отменить правки опоры"
                                    onClick={() => {
                                        if (added) {
                                            editor.cancelAddition('fulcrums', item.id)
                                            return
                                        }
                                        diagnosis?.reset(item.id)
                                        editor.change(
                                            syncFulcrumMarkers({
                                                ...editor.draft,
                                                fulcrums: editor.draft.fulcrums.map((f) =>
                                                    f.id === item.id
                                                        ? restoreFulcrumCard(
                                                              editor.draft,
                                                              f,
                                                              snapshot,
                                                          )
                                                        : f,
                                                ),
                                            }),
                                        )
                                        confirm()
                                    }}
                                >
                                    <X className="size-4" />
                                </Button>
                            </>
                        ) : (
                            <DialogTrigger asChild>
                                <Button
                                    size="icon"
                                    variant="ghost"
                                    className="hover:bg-transparent"
                                    aria-label={`Удалить опору ${item.id}`}
                                >
                                    <Trash2 className="size-4" />
                                </Button>
                            </DialogTrigger>
                        )}
                    </div>
                </div>
                {snapshot && <FulcrumProperties editor={editor} item={item} />}
                <DialogContent>
                    <DialogTitle>Удаление опоры</DialogTitle>
                    <DialogDescription>
                        Удалить опору {name}?
                        {deleting && (
                            <RemovalDescription
                                collection="fulcrums"
                                editor={editor}
                                id={item.id}
                            />
                        )}
                    </DialogDescription>
                    <div className="flex justify-end gap-2">
                        <Button variant="outline" onClick={() => setDeleting(false)}>
                            Отмена удаления
                        </Button>
                        <Button
                            onClick={() => {
                                editor.remove('fulcrums', item.id)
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

export function FulcrumProperties({editor, item}: {editor: AggregateEditorState; item: DraftItem}) {
    return (
        <div className="mt-3 space-y-3">
            <FulcrumFields editor={editor} item={item} />
            <Collapsible>
                <CollapsibleTrigger asChild>
                    <Button variant="ghost" className="group px-0 font-bold">
                        <ChevronDown className="size-4 group-data-[state=closed]:-rotate-90" />
                        Подшипники
                    </Button>
                </CollapsibleTrigger>
                <CollapsibleContent>
                    <NestedElements editor={editor} parent={item.id} kind="bearings" />
                </CollapsibleContent>
            </Collapsible>
        </div>
    )
}
