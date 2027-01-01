import {Trash2} from 'lucide-react'
import {useState} from 'react'

import type {CatalogItem} from '@/entities/catalog'
import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    DialogTrigger,
} from '@/shared/ui/dialog'
import {ScrollPanel} from '@/shared/ui/scroll-area'

import {useRepairWorkCapabilities} from '../hooks/useRepairWorkCapabilities'
import {useRepairWorkMutation} from '../hooks/useRepairWorkEditor'
import {repairWorkCode, repairWorkName} from '../model/repair-work'

/** Фиксирует состав ветки на момент открытия подтверждения. */
export function DeleteRepairWork({
    items,
    item,
    disabled,
    onDeleted,
}: {
    items: CatalogItem[]
    item?: CatalogItem
    disabled: boolean
    onDeleted: (item: CatalogItem, works: CatalogItem[]) => void
}) {
    const [target, setTarget] = useState<{
        item: CatalogItem
        works: CatalogItem[]
        branch: boolean
    }>()
    const prefix = item?.ciid
    const capabilities = useRepairWorkCapabilities(!!prefix && /^\d+(?:\.\d+)*\.?$/.test(prefix))
    const works = prefix
        ? items.filter(
              (row) =>
                  row.catalog_id === item?.catalog_id &&
                  !row.deleted_at &&
                  row.ciid?.startsWith(prefix),
          )
        : []
    const supported =
        works.some((row) => row.id === item?.id) &&
        (capabilities?.branch ||
            (capabilities?.remove &&
                works.length === 1 &&
                repairWorkCode.safeParse(prefix).success))
    const remove = useRepairWorkMutation()
    return (
        <Dialog
            open={!!target}
            onOpenChange={(open) => {
                if (!remove.isPending)
                    setTarget(
                        open && item ? {item, works, branch: !!capabilities?.branch} : undefined,
                    )
            }}
        >
            <DialogTrigger asChild>
                <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    className="rounded p-0 [&_svg]:size-5!"
                    aria-label="Удалить ремонтную работу"
                    title="Удалить ремонтную работу"
                    disabled={disabled || !supported || remove.isPending}
                >
                    <Trash2 />
                </Button>
            </DialogTrigger>
            <DialogContent className="font-catalogs" showCloseButton={false}>
                <DialogTitle>Удалить вид работы?</DialogTitle>
                <ScrollPanel className="max-h-[50vh]">
                    <DialogDescription className="wrap-anywhere whitespace-pre-line text-black">
                        {target?.works
                            .map((row) => row.ciid + ' — ' + repairWorkName(row))
                            .join('\n')}
                    </DialogDescription>
                </ScrollPanel>
                <div className="flex justify-end gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        disabled={remove.isPending}
                        onClick={() => setTarget(undefined)}
                    >
                        Нет
                    </Button>
                    <Button
                        type="button"
                        variant="destructive"
                        disabled={
                            disabled ||
                            !supported ||
                            remove.isPending ||
                            target?.item.id !== item?.id ||
                            target?.item.ciid !== prefix ||
                            (target?.branch && !capabilities?.branch)
                        }
                        onClick={() => {
                            if (target)
                                remove.mutate(
                                    {...target, remove: true},
                                    {
                                        onSuccess: (deleted, _draft, session) => {
                                            if (session?.isActive())
                                                onDeleted(deleted, target.works)
                                        },
                                        onSettled: () => setTarget(undefined),
                                    },
                                )
                        }}
                    >
                        Да
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
