import {useEffect, useRef, useState} from 'react'

import type {SchemeKind, SchemeRect} from '../model/schemes'
import {changeSchemeRect, schemePercentRect, schemeTextRect} from '../utils/scheme-canvas'
import {formatSchemeRect} from '../utils/scheme-texts'
import type {DraftItem} from '../utils/utils'

/** Управляет перетаскиванием и размерами пометки, освобождая обработчики при размонтировании. */
export function useSchemeCanvas(
    scheme: SchemeKind,
    onPlacement: (id: string, placement: string) => void,
    activeItem?: DraftItem,
    imageSize?: {width: number; height: number},
) {
    const surface = useRef<HTMLDivElement>(null)
    const [selection, setSelection] = useState<{
        x: number
        y: number
        width: number
        height: number
    } | null>(null)
    const [moving, setMoving] = useState<{id: string; rect: SchemeRect; pending: boolean} | null>(
        null,
    )
    const cleanup = useRef<(() => void) | null>(null)
    useEffect(() => () => cleanup.current?.(), [])
    useEffect(() => {
        if (!moving?.pending) return
        if (!activeItem || activeItem.id !== moving.id) {
            // Убираем временное положение при смене выбранного элемента.
            // oxlint-disable-next-line react/set-state-in-effect
            setMoving(null)
            return
        }
        const position = schemeTextRect(activeItem, scheme)
        if (
            position?.unit === '%' &&
            formatSchemeRect(position.rect) === formatSchemeRect(moving.rect)
        ) {
            // Черновик подтвердил координаты, временное положение больше не нужно.
            // oxlint-disable-next-line react/set-state-in-effect
            setMoving(null)
        }
    }, [moving, activeItem, scheme])
    const start = (
        event: React.MouseEvent,
        item: DraftItem,
        resize: boolean | 'tl' | 'tr' | 'bl' | 'br',
    ) => {
        event.preventDefault()
        const bounds = surface.current?.getBoundingClientRect()
        if (!bounds?.width || !bounds.height) return
        const initial =
            moving?.id === item.id
                ? moving.rect
                : schemePercentRect(item, scheme, imageSize ?? bounds)
        if (!initial) return
        const x = event.clientX,
            y = event.clientY
        let current = initial
        let changed = false
        const move = (next: MouseEvent) => {
            const dx = ((next.clientX - x) / bounds.width) * 100,
                dy = ((next.clientY - y) / bounds.height) * 100
            if (resize && imageSize) {
                const sizeDx = ((next.clientX - x) / imageSize.width) * 100
                const sizeDy = ((next.clientY - y) / imageSize.height) * 100
                const resized = changeSchemeRect(initial, sizeDx, sizeDy, resize)
                current = {
                    ...resized,
                    x: Math.max(
                        0,
                        initial.x + ((resized.x - initial.x) * imageSize.width) / bounds.width,
                    ),
                    y: Math.max(
                        0,
                        initial.y + ((resized.y - initial.y) * imageSize.height) / bounds.height,
                    ),
                }
            } else current = changeSchemeRect(initial, dx, dy, resize)
            changed =
                current.x !== initial.x ||
                current.y !== initial.y ||
                current.width !== initial.width ||
                current.height !== initial.height
            setMoving({id: item.id, rect: current, pending: false})
        }
        const removeListeners = () => {
            window.removeEventListener('mousemove', move)
            window.removeEventListener('mouseup', stop)
        }
        const stop = () => {
            removeListeners()
            cleanup.current = null
            if (changed) {
                setMoving({id: item.id, rect: current, pending: true})
                onPlacement(item.id, formatSchemeRect(current))
            } else setMoving(null)
        }
        cleanup.current?.()
        cleanup.current = removeListeners
        window.addEventListener('mousemove', move)
        window.addEventListener('mouseup', stop)
    }

    const draw = (event: React.MouseEvent, apply: (placement: string) => void) => {
        if (event.button !== 0) return
        const bounds = surface.current?.getBoundingClientRect()
        if (!bounds?.width || !bounds.height) return
        event.preventDefault()
        const x = event.clientX,
            y = event.clientY
        const calculate = (end: MouseEvent) => {
            const clamp = (v: number) => Math.max(0, Math.min(100, v))
            const x1 = clamp(((Math.min(x, end.clientX) - bounds.left) / bounds.width) * 100)
            const x2 = clamp(((Math.max(x, end.clientX) - bounds.left) / bounds.width) * 100)
            const y1 = clamp(((Math.min(y, end.clientY) - bounds.top) / bounds.height) * 100)
            const y2 = clamp(((Math.max(y, end.clientY) - bounds.top) / bounds.height) * 100)
            return {x: x1, y: y1, width: x2 - x1, height: y2 - y1}
        }
        const move = (next: MouseEvent) => setSelection(calculate(next))
        const stop = (end: MouseEvent) => {
            window.removeEventListener('mousemove', move)
            window.removeEventListener('mouseup', stop)
            cleanup.current = null
            setSelection(null)
            if (Math.abs(end.clientX - x) < 10 || Math.abs(end.clientY - y) < 10) return
            const rect = calculate(end)
            if (rect.width && rect.height) apply(formatSchemeRect(rect))
        }
        cleanup.current?.()
        cleanup.current = () => {
            window.removeEventListener('mousemove', move)
            window.removeEventListener('mouseup', stop)
        }
        window.addEventListener('mousemove', move)
        window.addEventListener('mouseup', stop)
    }

    return {surface, start, draw, selection, moving}
}
