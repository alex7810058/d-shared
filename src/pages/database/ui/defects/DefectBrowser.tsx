import {useRef, useState} from 'react'

import type {CatalogItem} from '@/entities/catalog'
import {DefectCatalog} from '@/features/defect-catalog'
import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'

export function DefectBrowser({
    items,
    selectedId,
    close,
}: {
    items: CatalogItem[]
    selectedId?: number
    close: () => void
}) {
    const [id, setId] = useState(selectedId)
    const content = useRef<HTMLDivElement>(null)
    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) close()
            }}
        >
            <DialogContent
                ref={content}
                onPointerDownOutside={(event) => {
                    // Вложенный диалог может получить событие закрытия от клика по своей строке.
                    const target = event.detail.originalEvent.target
                    if (target instanceof Node && content.current?.contains(target))
                        event.preventDefault()
                }}
                className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-300"
            >
                <DialogTitle className="m-0 text-[19px]">Браузер дефектов</DialogTitle>
                <DialogDescription className="sr-only">
                    Справочные дефекты и их правила диагностики.
                </DialogDescription>
                <DefectCatalog
                    suppliedItems={items}
                    selectedId={id}
                    onSelect={setId}
                    className="h-175"
                />
                <div className="flex shrink-0 justify-end border-t px-6 py-4">
                    <Button variant="outline" aria-label="Закрыть справочник" onClick={close}>
                        Закрыть
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
