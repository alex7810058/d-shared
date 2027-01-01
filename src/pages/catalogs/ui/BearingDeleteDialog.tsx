import {toast} from 'sonner'

import {useBearingForm, useRemoveBearingFolder} from '@/features/bearing-editor'
import type {CatalogNode} from '@/features/catalog-tree'
import {getNatsErrorMessage} from '@/shared/api'
import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'

export function BearingDeleteDialog({
    node,
    firmModelCount,
    catalogId,
    onCancel,
    onDeleted,
}: {
    node: CatalogNode
    firmModelCount: number | null | undefined
    catalogId: number
    onCancel: () => void
    onDeleted: (nodeId: string) => void
}) {
    const firm = node.kind === 'folder'
    const title = firm ? 'Удалить фирму' : 'Удалить подшипник'
    const categoryId = node.bearingCategoryId ?? Number(node.id)
    const {remove} = useBearingForm()
    const removeFolder = useRemoveBearingFolder()
    const pending = remove.isPending || removeFolder.isPending

    async function confirm() {
        try {
            if (firm && node.bearingTypeId === undefined) {
                await removeFolder.mutateAsync(categoryId)
            } else {
                await remove.mutateAsync({id: node.bearingTypeId ?? Number(node.id), catalogId})
            }
            onDeleted(node.id)
            toast.success(firm ? 'Фирма удалена' : 'Подшипник удалён')
        } catch (error) {
            toast.error(getNatsErrorMessage(error))
        }
    }

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open && !pending) onCancel()
            }}
        >
            <DialogContent className="font-catalogs gap-4 rounded-lg">
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription>
                    {`${title} «${node.name}»?`}
                    {firmModelCount !== undefined &&
                        (firmModelCount === null
                            ? ' Число подшипников этой фирмы пока недоступно.'
                            : ` Подшипников этой фирмы — ${firmModelCount}.`)}
                </DialogDescription>
                <div className="flex flex-wrap justify-end gap-3">
                    <Button
                        variant="outline"
                        className="catalog-action-outline border-2"
                        disabled={pending}
                        onClick={onCancel}
                    >
                        Отмена
                    </Button>
                    <Button
                        variant="destructive"
                        className="catalog-action bg-red-600 hover:bg-red-700"
                        disabled={pending}
                        onClick={() => void confirm()}
                    >
                        Удалить
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
