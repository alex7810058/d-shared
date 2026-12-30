import {useContext, useState} from 'react'

import {Button} from '@/shared/ui/button'
import {ContextMenuContent, ContextMenuItem} from '@/shared/ui/context-menu'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'

import {useStandardActions} from '../hooks/useStandardActions'
import {TreeClipboardContext} from '../model/tree-clipboard'
import {StandardFolderDialog} from './StandardFolderDialog'
import {StandardPropertiesDialog} from './StandardPropertiesDialog'

type Props = {
    nodeId: string
    parentId?: string | null
    kind: 'unit' | 'placement'
    name: string
    revision?: number
    refresh: () => void
    onCreate?: (id?: string) => void
    protectedDraft?: boolean
    selected?: boolean
}
export function StandardContextActions({
    nodeId,
    parentId,
    kind,
    name,
    revision,
    refresh,
    onCreate,
    protectedDraft = false,
    selected = true,
}: Props) {
    const clipboard = useContext(TreeClipboardContext)
    const category = kind === 'placement' ? nodeId : parentId
    const parentCategoryId = category ? Number(category.replace(/^placement:standard:/, '')) : null
    const etalonId = Number(nodeId.replace(/^unit:standard:/, ''))
    const action = useStandardActions(nodeId, refresh, onCreate, protectedDraft && selected)
    const [folderOpen, setFolderOpen] = useState(false)
    const target = nodeId.replace(/^placement:standard:/, '')
    return (
        <>
            <ContextMenuContent
                onCloseAutoFocus={(event) => {
                    if (action.dialog || folderOpen) event.preventDefault()
                }}
            >
                {kind === 'placement' && (
                    <ContextMenuItem onSelect={() => setFolderOpen(true)}>
                        Создать подпапку
                    </ContextMenuItem>
                )}
                {kind === 'placement' && (
                    <ContextMenuItem onSelect={() => action.setDialog('create')}>
                        Создать эталон
                    </ContextMenuItem>
                )}
                {kind === 'unit' && (
                    <ContextMenuItem onSelect={action.openProperties}>Свойства</ContextMenuItem>
                )}
                {kind === 'unit' && (
                    <ContextMenuItem
                        disabled={!clipboard || clipboard.busy || protectedDraft || !revision}
                        onSelect={() => void clipboard?.copy(etalonId, revision)}
                    >
                        Копировать
                    </ContextMenuItem>
                )}
                <ContextMenuItem
                    disabled={!clipboard?.hasSource || clipboard.busy || protectedDraft}
                    onSelect={() =>
                        void clipboard?.paste({
                            kind: 'standard',
                            parentCategoryId,
                            afterEtalonId: kind === 'unit' ? etalonId : null,
                        })
                    }
                >
                    Вставить
                </ContextMenuItem>
                {
                    <ContextMenuItem
                        variant="destructive"
                        disabled={protectedDraft}
                        onSelect={() => action.setDialog('delete')}
                    >
                        Удалить
                    </ContextMenuItem>
                }
            </ContextMenuContent>
            {folderOpen && (
                <StandardFolderDialog
                    parent={target}
                    close={() => setFolderOpen(false)}
                    refresh={(id) => {
                        refresh()
                        onCreate?.(id)
                    }}
                />
            )}
            {action.error && !action.dialog && <p role="alert">{action.error}</p>}
            {(action.dialog === 'create' || action.dialog === 'properties') && (
                <StandardPropertiesDialog
                    key={action.data?.revision ?? 'empty'}
                    reload={action.dialog === 'properties' ? action.reloadProperties : undefined}
                    protectedDraft={protectedDraft}
                    uncertain={action.uncertain}
                    create={action.dialog === 'create'}
                    data={action.data}
                    busy={action.busy}
                    error={action.error}
                    close={() => action.setDialog(null)}
                    save={(data, onNameError) => void action.save(data, target, onNameError)}
                />
            )}
            {action.dialog === 'delete' && (
                <Dialog
                    open
                    onOpenChange={(open) => {
                        if (!open && !action.busy) action.setDialog(null)
                    }}
                >
                    <DialogContent>
                        <DialogTitle>
                            {kind === 'placement' ? 'Удалить папку' : 'Удалить эталон'}
                        </DialogTitle>
                        <DialogDescription>
                            {kind === 'placement'
                                ? `Папка «${name}» вместе с подпапками и эталонами исчезнет из дерева. Все данные сохранятся в базе.`
                                : `Удалить эталон «${name}» из дерева? Запись будет помечена удалённой; связанные данные не удаляются.`}
                        </DialogDescription>
                        {action.error && <p role="alert">{action.error}</p>}
                        <div className="flex justify-end gap-2">
                            <Button
                                variant="outline"
                                onClick={() => action.setDialog(null)}
                                disabled={action.busy}
                            >
                                Отмена
                            </Button>
                            <Button
                                variant="destructive"
                                disabled={action.busy || protectedDraft}
                                onClick={() =>
                                    action.remove(kind === 'placement' ? target : null, revision)
                                }
                            >
                                Удалить
                            </Button>
                        </div>
                    </DialogContent>
                </Dialog>
            )}
        </>
    )
}
