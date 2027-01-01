import {ChevronRight} from 'lucide-react'
import {useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react'

import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'

import {AppListItem} from '../app-list-item'
import type {AppTreeItem} from './types'

const rowsPerBatch = 80

type AppTreeProps = {
    size?: 'sm'
    variant?: 'catalog'
    items: AppTreeItem[]
    itemContent: (item: AppTreeItem) => ReactNode
    itemPrepend?: (item: AppTreeItem) => ReactNode
    itemAppend?: (item: AppTreeItem) => ReactNode
    isActive?: (item: AppTreeItem) => boolean
    className?: string
    defaultExpanded?: ReadonlyArray<string>
    /** Ветви, которые дерево раскрывает при изменении переданного пути. */
    expandOnChange?: ReadonlyArray<string>
    storageKey?: string
    /**
     * Принудительно раскрытые узлы (по href).
     *
     * Семантика:
     *   - undefined  — режим не активен, дерево живёт своим expanded
     *                  (из localStorage и кликов пользователя);
     *   - string[]   — режим активен (например, поиск). Показывает
     *                  ровно эти узлы раскрытыми. Не пишет в localStorage
     *                  и не трогает локальный expanded — при снятии
     *                  override (возврат к undefined) дерево мгновенно
     *                  возвращается к тому состоянию, которое было
     *                  до включения override.
     */
    forceExpanded?: string[]
}

/** Отображает дерево и сохраняет раскрытые узлы по ключу экземпляра. */
export function AppTree({
    size,
    variant,
    items,
    itemContent,
    itemPrepend,
    itemAppend,
    isActive,
    className,
    defaultExpanded,
    expandOnChange,
    storageKey,
    forceExpanded,
}: AppTreeProps) {
    const [expanded, setExpanded] = useState(() => {
        if (storageKey !== undefined) {
            try {
                const raw = window.localStorage.getItem(storageKey)
                const parsed: unknown = raw === null ? null : JSON.parse(raw)
                if (
                    Array.isArray(parsed) &&
                    parsed.every((id): id is string => typeof id === 'string')
                )
                    return new Set(parsed)
            } catch {
                // Если хранилище недоступно, используем начальное состояние дерева.
            }
        }
        return new Set(defaultExpanded ?? [])
    })

    const [previousPath, setPreviousPath] = useState<ReadonlyArray<string>>()
    if (expandOnChange !== previousPath) {
        setPreviousPath(expandOnChange)
        if (expandOnChange?.some((id) => !expanded.has(id))) {
            setExpanded(new Set([...expanded, ...expandOnChange]))
        }
    }

    useEffect(() => {
        if (storageKey === undefined) return
        try {
            window.localStorage.setItem(storageKey, JSON.stringify([...expanded]))
        } catch {
            // Дерево остаётся доступным без сохранения состояния.
        }
    }, [expanded, storageKey])

    const toggle = useCallback((href: string) => {
        setExpanded((prev) => {
            const next = new Set(prev)
            if (next.has(href)) {
                next.delete(href)
            } else {
                next.add(href)
            }
            return next
        })
    }, [])

    if (items.length === 0) return null

    // Эффективное множество для рендера.
    // forceExpanded перебивает локальный expanded, но не пишет в него.
    const effectiveExpanded = forceExpanded !== undefined ? new Set(forceExpanded) : expanded

    return (
        <div className={cn('select-none', className)}>
            <AppTreeList
                items={items}
                size={size}
                variant={variant}
                itemContent={itemContent}
                itemPrepend={itemPrepend}
                itemAppend={itemAppend}
                isActive={isActive}
                depth={0}
                expanded={effectiveExpanded}
                onToggle={forceExpanded === undefined ? toggle : undefined}
            />
        </div>
    )
}

type AppTreeListProps = {
    size?: 'sm'
    variant?: 'catalog'
    items: AppTreeItem[]
    itemContent: (item: AppTreeItem) => ReactNode
    itemPrepend?: (item: AppTreeItem) => ReactNode
    itemAppend?: (item: AppTreeItem) => ReactNode
    isActive?: (item: AppTreeItem) => boolean
    depth: number
    expanded: Set<string>
    onToggle?: (href: string) => void
}

/**
 * Внутренний рекурсивный список. Не экспортируется.
 */
function AppTreeList({
    items,
    size,
    variant,
    itemContent,
    itemPrepend,
    itemAppend,
    isActive,
    depth,
    expanded,
    onToggle,
}: AppTreeListProps) {
    const [visibleCount, setVisibleCount] = useState(rowsPerBatch)
    const more = useRef<HTMLLIElement>(null)
    const list = useRef<HTMLUListElement>(null)
    const focusRow = useRef<number | null>(null)
    const hasMore = visibleCount < items.length
    const showMore = useCallback(
        () =>
            setVisibleCount((current) =>
                current === visibleCount ? current + rowsPerBatch : current,
            ),
        [visibleCount],
    )

    useEffect(() => {
        if (!hasMore || !more.current || typeof IntersectionObserver === 'undefined') return
        const observer = new IntersectionObserver(([entry]) => {
            if (entry?.isIntersecting) {
                observer.disconnect()
                showMore()
            }
        })
        observer.observe(more.current)
        return () => observer.disconnect()
    }, [hasMore, showMore])

    useLayoutEffect(() => {
        if (focusRow.current === null) return
        list.current?.children
            .item(focusRow.current)
            ?.querySelector<HTMLElement>('button:not(:disabled), a[href]')
            ?.focus()
        focusRow.current = null
    }, [visibleCount])

    if (items.length === 0) return null
    const catalog = variant === 'catalog'
    return (
        <ul
            ref={list}
            className={cn(
                catalog && depth > 0 && 'pl-4',
                !catalog &&
                    depth > 0 &&
                    'relative pl-6.5 before:absolute before:top-0 before:bottom-3.75 before:left-3.75 before:block before:border-r before:border-[#ddd] before:content-[""]',
                !catalog && depth > 0 && size === 'sm' && 'before:bottom-2.25',
            )}
        >
            {items.slice(0, visibleCount).map((item) => {
                const children = Array.isArray(item.children) ? item.children : []
                const hasChildren = children.length > 0
                const active = isActive?.(item) ?? false
                const collapsed = hasChildren && !expanded.has(item.href)

                return (
                    <li
                        key={item.href}
                        className={cn(
                            'relative',
                            !catalog &&
                                item.kind === 'item' &&
                                'before:absolute before:top-[16px] before:right-full before:-left-2.5 before:block before:border-t before:border-[#ddd] before:content-[""] last:after:absolute last:after:top-4.25 last:after:bottom-0 last:after:-left-2.75 last:after:block last:after:border-r last:after:border-white last:after:content-[""]',
                            !catalog &&
                                item.kind === 'item' &&
                                size === 'sm' &&
                                'before:top-3.25 last:after:top-3.5',
                        )}
                    >
                        <div
                            className={cn(
                                'flex items-start',
                                catalog
                                    ? 'hover:bg-accent-10 [&>div]:min-w-0 [&>div>div]:min-w-0 [&>div>div>button]:pl-2.5'
                                    : 'rounded-[6px] hover:bg-accent',
                                size === 'sm' && 'text-[14px]',
                                active &&
                                    (catalog
                                        ? 'bg-blue-20 hover:bg-blue-20'
                                        : 'bg-[#cce5ff] hover:bg-[#cce5ff]'),
                                !catalog &&
                                    hasChildren &&
                                    !collapsed &&
                                    'relative before:absolute before:top-8 before:bottom-0 before:left-3.75 before:block before:border-r before:border-[#ddd] before:content-[""]',
                                !catalog &&
                                    hasChildren &&
                                    !collapsed &&
                                    active &&
                                    'before:border-white before:opacity-30',
                            )}
                        >
                            {hasChildren ? (
                                <Button
                                    variant="ghost"
                                    size="default"
                                    className={cn(
                                        'h-8 w-8 shrink-0 cursor-default self-center rotate-90 bg-transparent p-0 transition-none hover:bg-transparent',
                                        size === 'sm' && 'h-6.5',
                                        catalog &&
                                            'size-6 rounded-none transition-transform hover:text-current [&_svg]:size-4!',
                                        collapsed && 'rotate-0',
                                        item.kind === 'item' && 'hidden',
                                    )}
                                    aria-label={collapsed ? 'Развернуть' : 'Свернуть'}
                                    disabled={!onToggle}
                                    aria-expanded={!collapsed}
                                    onClick={() => onToggle?.(item.href)}
                                >
                                    <ChevronRight />
                                </Button>
                            ) : catalog || item.kind === 'folder' ? (
                                <span
                                    aria-hidden="true"
                                    className={cn(
                                        'h-8 w-8 shrink-0 opacity-0',
                                        size === 'sm' && 'h-6.5',
                                        catalog && 'w-6',
                                    )}
                                />
                            ) : null}
                            <AppListItem
                                size={size}
                                prepend={itemPrepend?.(item)}
                                append={itemAppend?.(item)}
                            >
                                {itemContent(item)}
                            </AppListItem>
                        </div>

                        {hasChildren && !collapsed && (
                            <AppTreeList
                                items={children}
                                size={size}
                                variant={variant}
                                itemContent={itemContent}
                                itemPrepend={itemPrepend}
                                itemAppend={itemAppend}
                                isActive={isActive}
                                depth={depth + 1}
                                expanded={expanded}
                                onToggle={onToggle}
                            />
                        )}
                    </li>
                )
            })}
            {hasMore && (
                <li ref={more} className="px-2 py-1">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={(event) => {
                            if (event.detail === 0 && visibleCount + rowsPerBatch >= items.length)
                                focusRow.current = visibleCount
                            showMore()
                        }}
                    >
                        Показать ещё
                    </Button>
                </li>
            )}
        </ul>
    )
}
