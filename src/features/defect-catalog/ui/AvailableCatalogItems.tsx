import {Search} from 'lucide-react'
import {useRef, useState, type ReactNode} from 'react'

import type {CatalogItem} from '@/entities/catalog'
import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input'
import {ScrollableTable, TableBody, TableCell, TableRow} from '@/shared/ui/table'

export function AvailableCatalogItems({
    label,
    searchPlaceholder = 'Поиск по названию',
    items,
    onAdd,
    action,
}: {
    label: string
    searchPlaceholder?: string
    items: Pick<CatalogItem, 'id' | 'name'>[]
    onAdd: (id: number) => void
    action?: (clearSearch: () => void) => ReactNode
}) {
    const [search, setSearch] = useState('')
    const searchInput = useRef<HTMLInputElement>(null)
    const query = search.trim().toLocaleLowerCase()
    const matches = items.filter((item) => item.name.toLocaleLowerCase().includes(query))

    return (
        <div className="flex max-h-125 min-w-0 flex-col overflow-hidden rounded-md border">
            <div className="bg-gray-5 shrink-0 space-y-2 border-b px-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h5 className="text-sm font-semibold">{label}</h5>
                    {action?.(() => setSearch(''))}
                </div>
                <div className="relative">
                    <Search
                        aria-hidden="true"
                        className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                    />
                    <Input
                        ref={searchInput}
                        type="search"
                        aria-label={`Поиск: ${label.toLocaleLowerCase()}`}
                        placeholder={searchPlaceholder}
                        className="h-8 pl-9 text-sm"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter') event.preventDefault()
                        }}
                    />
                </div>
            </div>
            <ScrollableTable aria-label={label}>
                <TableBody>
                    {matches.map((item) => (
                        <TableRow key={item.id} className="hover:bg-accent-10">
                            <TableCell className="whitespace-normal">{item.name}</TableCell>
                            <TableCell className="w-px py-1 text-right">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="border-blue-80 text-blue-80 hover:bg-blue-10 hover:text-blue-80"
                                    aria-label={`Добавить: ${item.name}`}
                                    title={`Добавить: ${item.name}`}
                                    onClick={() => {
                                        onAdd(item.id)
                                        searchInput.current?.focus()
                                    }}
                                >
                                    Добавить
                                </Button>
                            </TableCell>
                        </TableRow>
                    ))}
                    {matches.length === 0 && (
                        <TableRow>
                            <TableCell
                                className="text-muted-foreground px-3 py-4 whitespace-normal"
                                colSpan={2}
                            >
                                {items.length ? 'Ничего не найдено' : 'Нет доступных записей'}
                            </TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </ScrollableTable>
        </div>
    )
}
