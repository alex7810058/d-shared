import {useMemo, useState} from 'react'

import type {CatalogItem} from '@/entities/catalog'
import {CommandEmpty, CommandItem, CommandList} from '@/shared/ui/command'

import {bearingDetails} from '../../utils/bearing-model'

const pageSize = 50

/** Поиск охватывает весь справочник. В список добавляем только очередную порцию результатов. */
export function BearingSearchResults({
    options,
    kind,
    query,
    choose,
}: {
    options: CatalogItem[]
    kind: unknown
    query: string
    choose: (id: string) => void
}) {
    const [limit, setLimit] = useState(pageSize)
    const matches = useMemo(
        () =>
            options.filter(
                (row) =>
                    (!kind || bearingDetails(row)?.kind === kind) &&
                    (!query || row.name.toLocaleLowerCase('ru').includes(query)),
            ),
        [options, kind, query],
    )
    return (
        <CommandList
            onScroll={({currentTarget: list}) => {
                if (
                    limit < matches.length &&
                    list.scrollHeight - list.scrollTop - list.clientHeight <= list.clientHeight
                ) {
                    setLimit(limit + pageSize)
                }
            }}
        >
            <CommandEmpty>Подшипники не найдены</CommandEmpty>
            {matches.slice(0, limit).map((row) => (
                <CommandItem
                    key={row.id}
                    value={String(row.id)}
                    onSelect={choose}
                    className="hover:bg-accent-10 flex flex-col items-start"
                >
                    <span>{row.name}</span>
                    <span className="text-muted-foreground text-xs">{row.path}</span>
                </CommandItem>
            ))}
        </CommandList>
    )
}
