import {useState} from 'react'

import {blockTypeValue} from '@/entities/aggregate'
import type {SchemeObject} from '@/entities/diagnosis'
import {keepMachineDialogOpen} from '@/entities/machine-properties'
import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogTitle, DialogDescription} from '@/shared/ui/dialog'
import {ScrollArea} from '@/shared/ui/scroll-area'

import type {AggregateDraft} from '../../api/aggregate-draft-api'
import {useAggregateEditor, type AggregateEditorState} from '../../hooks/useAggregateEditor'
import {useNestedForm} from '../../hooks/useNestedForm'
import {
    SchemeFulcrumContext,
    useSchemeFulcrums,
    type SchemeDiagnosisEditor,
} from '../../hooks/useSchemeFulcrums'
import {useSchemeProperties} from '../../hooks/useSchemeProperties'
import {schemeObject} from '../../utils/scheme-object'
import {applySupplement} from '../../utils/supplement'
import {referenceValue, textValue, type DraftItem} from '../../utils/utils'
import {BlockTabs} from '../BlockTabs'
import {SupplementFields} from '../common/SupplementFields'
import {FulcrumProperties} from '../fulcrums/BlockFulcrums'
import {ShaftProperties} from '../shafts/BlockShafts'
import {TransmissionProperties} from '../transmissions/BlockTransmissions'

type Props = {target: SchemeObject; close: () => void; diagnosis?: SchemeDiagnosisEditor}
const titles = {
    block: 'Свойства блока',
    shaft: 'Свойства вала',
    transmission: 'Свойства передачи',
    fulcrum: 'Свойства опоры',
    supplement: 'Управление довесками',
}

export function SchemePropertiesDialog({uid, target, close, diagnosis}: Props & {uid: number}) {
    const {initial, found, error} = useSchemeProperties(uid, target)
    if (found && initial)
        return (
            <ObjectEditor
                initial={initial}
                blockId={found.block.id}
                target={target}
                diagnosis={diagnosis}
                close={close}
            />
        )
    return (
        <Dialog open onOpenChange={(open) => !open && close()}>
            <DialogContent>
                <DialogTitle>{titles[target.kind]}</DialogTitle>
                <DialogDescription>{error ?? 'Загрузка свойств…'}</DialogDescription>
            </DialogContent>
        </Dialog>
    )
}

function ObjectEditor({
    initial,
    blockId,
    target,
    diagnosis,
    close: dismiss,
}: Props & {initial: AggregateDraft; blockId: string}) {
    const [tab, setTab] = useState('general')
    const editor = useAggregateEditor(initial, undefined, {blockId, target, tab, setTab})
    const fulcrums = useSchemeFulcrums(editor, diagnosis)
    const close = () => {
        editor.discardProperties()
        dismiss()
    }
    const selected = schemeObject(editor.draft, target)
    const item = selected?.block.id === blockId ? selected.item : undefined
    const name = textValue(item?.name)
    return (
        <Dialog open onOpenChange={(open) => !open && !editor.busy && close()}>
            <DialogContent
                onEscapeKeyDown={keepMachineDialogOpen}
                showCloseButton={!editor.busy}
                className="flex max-h-[calc(100svh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl"
            >
                <DialogTitle className="m-0">
                    {titles[target.kind]}
                    {name && ' · ' + name}
                </DialogTitle>
                <DialogDescription className="sr-only">
                    Изменение свойств выбранного объекта схемы.
                </DialogDescription>
                <ScrollArea
                    orientation="vertical"
                    className="min-h-0"
                    viewportClassName="max-h-[calc(100svh-6rem)]"
                    contentClassName="grid gap-4 p-6"
                >
                    {!item ? (
                        <p role="alert">Объект отсутствует в текущей конфигурации.</p>
                    ) : (
                        <fieldset disabled={editor.busy} className="grid min-w-0 gap-4">
                            <SchemeFulcrumContext.Provider value={fulcrums.fields}>
                                {target.kind === 'block' && <BlockTabs editor={editor} />}
                                {target.kind === 'fulcrum' && (
                                    <FulcrumProperties editor={editor} item={item} />
                                )}
                            </SchemeFulcrumContext.Provider>
                            {target.kind === 'shaft' && (
                                <ShaftProperties editor={editor} item={item} />
                            )}
                            {target.kind === 'transmission' && (
                                <TransmissionProperties editor={editor} item={item} />
                            )}
                            {target.kind === 'supplement' ? (
                                <SupplementEditor editor={editor} item={item} close={close} />
                            ) : (
                                <Actions
                                    close={close}
                                    disabled={!editor.canSave}
                                    save={() =>
                                        editor.saveProperties(() => {
                                            void fulcrums.commit().then(close)
                                        })
                                    }
                                />
                            )}
                        </fieldset>
                    )}
                </ScrollArea>
            </DialogContent>
        </Dialog>
    )
}

function Actions({
    close,
    disabled,
    save,
}: {
    close: () => void
    disabled: boolean
    save: () => void
}) {
    return (
        <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={close}>
                Отмена
            </Button>
            <Button type="button" disabled={disabled} onClick={save}>
                Сохранить
            </Button>
        </div>
    )
}

function SupplementEditor({
    editor,
    item,
    close,
}: {
    editor: AggregateEditorState
    item: DraftItem
    close: () => void
}) {
    const {current, change, submit, error} = useNestedForm({
        item,
        kind: 'supplements',
        blockType: blockTypeValue(editor.block?.type),
        setNestedOpen: editor.setNestedOpen,
        apply: (next) => {
            if (!Array.isArray(editor.draft.supplements)) return
            const draft = applySupplement(
                editor.draft,
                editor.block,
                editor.draft.supplements,
                next,
                item,
            )
            editor.change(draft, referenceValue(item.shaft))
            editor.saveProperties(close)
        },
    })
    return (
        <>
            <SupplementFields existing item={current} change={change} />
            {error && <p role="alert">{error}</p>}
            <Actions close={close} disabled={editor.busy} save={() => void submit()} />
        </>
    )
}
