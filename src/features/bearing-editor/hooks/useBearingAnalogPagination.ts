import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'

import type {BearingAnalogResult} from '../model/bearing-analog-search'

const resultsPerBatch = 80

/** Раскрывает результаты порциями и переносит фокус с кнопки на первую новую строку. */
export function useBearingAnalogPagination(results: BearingAnalogResult[]) {
    const [visibleCount, setVisibleCount] = useState(resultsPerBatch)
    const viewportRef = useRef<HTMLDivElement>(null)
    const listRef = useRef<HTMLUListElement>(null)
    const showMoreRef = useRef<HTMLDivElement>(null)
    const nextFocusIndex = useRef<number | null>(null)
    const hasMore = visibleCount < results.length

    const showMore = useCallback(() => {
        if (showMoreRef.current?.contains(document.activeElement)) {
            nextFocusIndex.current = visibleCount
        }
        setVisibleCount((current) =>
            current === visibleCount ? current + resultsPerBatch : current,
        )
    }, [visibleCount])

    useEffect(() => {
        if (!hasMore || !showMoreRef.current || typeof IntersectionObserver === 'undefined') return
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry?.isIntersecting) {
                    observer.disconnect()
                    showMore()
                }
            },
            {root: viewportRef.current},
        )
        observer.observe(showMoreRef.current)
        return () => observer.disconnect()
    }, [hasMore, showMore])

    useLayoutEffect(() => {
        if (nextFocusIndex.current === null) return
        listRef.current?.children.item(nextFocusIndex.current)?.querySelector('button')?.focus()
        nextFocusIndex.current = null
    }, [visibleCount])

    return {
        visibleResults: results.slice(0, visibleCount),
        viewportRef,
        listRef,
        showMoreRef,
        hasMore,
        showMore,
    }
}
