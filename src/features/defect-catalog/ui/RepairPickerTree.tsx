import {ChevronDown, ChevronRight} from 'lucide-react'
import {useEffect, useRef} from 'react'

import type {CatalogNode} from '@/features/catalog-tree'
import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'

import {branchWorks} from '../model/repair-selection'
import {repairWorkLabel} from '../utils/utils'

type TreeProps = {
    nodes: CatalogNode[]
    query: string
    selected?: string
    marked: ReadonlySet<number>
    collapsed: ReadonlySet<string>
    onExpand: (code: string) => void
    onSelect: (code: string) => void
    onToggle: (node: CatalogNode, checked: boolean) => void
}

function matches(node: CatalogNode, query: string): boolean {
    return (
        node.id.toLocaleLowerCase('ru').includes(query) ||
        node.name.toLocaleLowerCase('ru').includes(query)
    )
}

function visible(node: CatalogNode, query: string): boolean {
    return matches(node, query) || node.children.some((child) => visible(child, query))
}

export function RepairPickerTree(props: TreeProps) {
    const {nodes, query} = props
    const filtered = query ? nodes.filter((node) => visible(node, query)) : nodes
    return (
        <ul>
            {filtered.map((node) => (
                <RepairRow key={node.id} node={node} {...props} />
            ))}
            {!filtered.length && <li className="p-3">Нет ремонтных работ</li>}
        </ul>
    )
}

function RepairRow({node, ...props}: TreeProps & {node: CatalogNode}) {
    const {query, selected, marked, onSelect, onToggle} = props
    const current = selected === node.id
    const row = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (current) row.current?.scrollIntoView?.({block: 'nearest'})
    }, [current])
    const expanded = !!query || !props.collapsed.has(node.id)
    const work = node.item && 'catalog_category_id' in node.item ? node.item : null
    const checked = work
        ? marked.has(work.id)
        : branchWorks(node).every((item) => marked.has(item.id))
    const question = work && node.id !== work.ciid ? repairWorkLabel(work) : node.id
    const label = (expanded ? 'Свернуть ' : 'Раскрыть ') + question
    return (
        <li>
            <div
                ref={row}
                className={cn(
                    'flex min-h-8 items-center gap-2 rounded px-1 hover:bg-accent-10',
                    current && 'bg-blue-20 hover:bg-blue-20',
                )}
            >
                {node.children.length ? (
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        disabled={!!query}
                        aria-label={label}
                        title={label}
                        aria-expanded={expanded}
                        className="hover:bg-transparent"
                        onClick={() => props.onExpand(node.id)}
                    >
                        {expanded ? <ChevronDown /> : <ChevronRight />}
                    </Button>
                ) : (
                    <span className="size-6 shrink-0" />
                )}
                <Checkbox
                    aria-label={'Отметить ' + question}
                    checked={checked}
                    onCheckedChange={(value) => onToggle(node, value === true)}
                />
                <Button
                    type="button"
                    variant="ghost"
                    aria-label={'Выбрать ' + question}
                    aria-pressed={current}
                    className={cn(
                        'h-auto min-w-0 flex-1 justify-start px-1 py-1 text-left font-normal wrap-anywhere whitespace-normal hover:bg-transparent',
                        node.children.length > 0 && 'font-semibold',
                    )}
                    onClick={() => onSelect(node.id)}
                >
                    {work ? repairWorkLabel(work) : node.id}
                </Button>
            </div>
            {!!node.children.length && expanded && (
                <div className="pl-5">
                    <RepairPickerTree
                        {...props}
                        nodes={node.children}
                        query={matches(node, query) ? '' : query}
                    />
                </div>
            )}
        </li>
    )
}
