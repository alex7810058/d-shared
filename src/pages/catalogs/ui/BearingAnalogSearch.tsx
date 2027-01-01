import {useMemo, useState} from 'react'

import {BearingAnalogPanel} from '@/features/bearing-editor'
import type {CatalogNode} from '@/features/catalog-tree'
import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogTitle, DialogTrigger} from '@/shared/ui/dialog'
import {ScrollPanel} from '@/shared/ui/scroll-area'

import {catalogNodePath} from '../model/catalog-details'

/** Открывает общий поиск и переводит справочник на выбранную модель. */
export function BearingAnalogSearch({
    disabled,
    firms,
    onSelect,
}: {
    disabled: boolean
    firms: CatalogNode[]
    onSelect: (node: CatalogNode) => void
}) {
    const [open, setOpen] = useState(false)
    const items = useMemo(
        () =>
            firms.flatMap((firm) =>
                firm.children.flatMap(({item}) => (item ? [{...item, firmName: firm.name}] : [])),
            ),
        [firms],
    )

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <Button
                    type="button"
                    variant="outline"
                    aria-label="Аналоги"
                    title="Поиск аналогов подшипников"
                    className="border-blue-80 text-blue-80 hover:bg-blue-10 h-11 rounded px-2 font-normal"
                    disabled={disabled}
                >
                    Аналоги
                </Button>
            </DialogTrigger>
            <DialogContent
                aria-describedby={undefined}
                className="flex max-h-[85vh] flex-col overflow-hidden text-black sm:max-w-4xl"
            >
                <DialogTitle>Поиск аналогов подшипников</DialogTitle>
                <ScrollPanel className="flex-auto">
                    <BearingAnalogPanel
                        items={items}
                        source="catalog"
                        onClose={() => setOpen(false)}
                        onSelect={({id}) => {
                            const node = catalogNodePath(firms, String(id)).at(-1)
                            if (!node?.item) return
                            onSelect(node)
                            setOpen(false)
                        }}
                    />
                </ScrollPanel>
            </DialogContent>
        </Dialog>
    )
}
