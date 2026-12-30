import {useQueryClient} from '@tanstack/react-query'
import {FolderPlus, Plus, Trash2} from 'lucide-react'
import {useState} from 'react'

import {queryKeys} from '@/shared/api'
import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'

import {useStandardActions} from '../hooks/useStandardActions'
import type {EquipmentRecord} from '../model/equipment'
import {StandardFolderDialog} from './StandardFolderDialog'
import {StandardPropertiesDialog} from './StandardPropertiesDialog'

export function StandardToolbar({
    selected,
    onCreate,
    protectedDraft = false,
}: {
    selected: EquipmentRecord | null
    onCreate?: (id: string) => void
    protectedDraft?: boolean
}) {
    const client = useQueryClient()
    const refresh = () => {
        void client.invalidateQueries({queryKey: queryKeys.equipment.standards})
    }
    const action = useStandardActions(selected?.id ?? '', refresh, onCreate)
    const [folder, setFolder] = useState<'root' | 'child' | null>(null)
    const parent =
        selected?.kind === 'placement'
            ? selected.sourceId
            : selected?.parentId?.replace(/^placement:standard:/, '')
    const canCreate = !!parent && /^\d+$/.test(parent)
    return (
        <>
            <div aria-label="Действия с эталонами" className="flex gap-1 px-1 pt-1">
                <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Создать папку"
                    title="Создать папку"
                    onClick={() => {
                        setFolder('root')
                    }}
                >
                    <FolderPlus />
                </Button>
                <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Создать подпапку"
                    title="Создать подпапку"
                    disabled={!canCreate}
                    onClick={() => {
                        setFolder('child')
                    }}
                >
                    <FolderPlus />
                </Button>
                <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Создать эталон"
                    title="Создать эталон"
                    onClick={() => action.setDialog('create')}
                >
                    <Plus />
                </Button>
                <Button
                    size="icon"
                    variant="ghost"
                    aria-label={selected?.kind === 'placement' ? 'Удалить папку' : 'Удалить эталон'}
                    title={selected?.kind === 'placement' ? 'Удалить папку' : 'Удалить эталон'}
                    disabled={!selected || protectedDraft}
                    onClick={() => action.setDialog('delete')}
                >
                    <Trash2 />
                </Button>
            </div>
            {folder && (
                <StandardFolderDialog
                    parent={folder === 'root' ? null : (parent ?? '')}
                    close={() => setFolder(null)}
                    refresh={(id) => {
                        refresh()
                        onCreate?.(id)
                    }}
                />
            )}
            {action.dialog === 'create' && (
                <StandardPropertiesDialog
                    create
                    data={action.data}
                    uncertain={action.uncertain}
                    busy={action.busy}
                    error={action.error}
                    close={() => action.setDialog(null)}
                    save={(data, onNameError) =>
                        void action.save(data, parent ?? null, onNameError)
                    }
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
                            {selected?.kind === 'placement' ? 'Удалить папку' : 'Удалить эталон'}
                        </DialogTitle>
                        <DialogDescription>
                            {selected?.kind === 'placement'
                                ? `Папка «${selected.name}» вместе с подпапками и эталонами исчезнет из дерева. Все данные сохранятся в базе.`
                                : `Удалить эталон «${selected?.name}» из дерева? Запись будет помечена удалённой; связанные данные не удаляются.`}
                        </DialogDescription>
                        {action.error && <p role="alert">{action.error}</p>}
                        <div className="flex justify-end gap-2">
                            <Button
                                variant="outline"
                                disabled={action.busy}
                                onClick={() => action.setDialog(null)}
                            >
                                Отмена
                            </Button>
                            <Button
                                variant="destructive"
                                disabled={action.busy || protectedDraft}
                                onClick={() =>
                                    action.remove(
                                        selected?.kind === 'placement' ? selected.sourceId : null,
                                        selected?.revision,
                                    )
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
