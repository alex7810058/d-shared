import {useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject} from 'react'

const minimumWidth = 400

function limitWidth(width: number) {
    return Math.min(Math.floor((window.innerWidth * 2) / 3), Math.max(minimumWidth, width))
}

/** Меняет ширину схемы и запоминает её после завершения перетаскивания. */
export function useSchemeWidth(
    identity: string,
    surface: RefObject<HTMLDivElement | null>,
    defaultWidth?: number,
) {
    const key = `diez.database.scheme-width.${identity}`
    const [state, setState] = useState<{key: string; width?: number}>({key: ''})
    const read = () => {
        try {
            const stored = Number(localStorage.getItem(key))
            return Number.isFinite(stored) && stored > 0 ? stored : undefined
        } catch {
            return undefined
        }
    }
    const width = state.key === key ? state.width : read()
    const setWidth = (next?: number) => setState({key, width: next})
    const drag = useRef<{id: number; x: number; start: number; previous?: number} | null>(null)

    const save = (next: number) => {
        setWidth(next)
        try {
            localStorage.setItem(key, String(next))
        } catch {
            // Масштаб остаётся доступным до закрытия схемы, если хранилище недоступно.
        }
    }

    const cancel = (event: PointerEvent<HTMLButtonElement>) => {
        const active = drag.current
        if (active?.id !== event.pointerId) return
        drag.current = null
        setWidth(active.previous)
    }

    const preferredWidth = width ?? defaultWidth
    return {
        width: preferredWidth === undefined ? undefined : Math.max(minimumWidth, preferredWidth),
        handle: {
            onPointerDown(event: PointerEvent<HTMLButtonElement>) {
                const start = surface.current?.getBoundingClientRect().width
                if (event.button !== 0 || drag.current || !start) return
                drag.current = {id: event.pointerId, x: event.clientX, start, previous: width}
                event.currentTarget.setPointerCapture?.(event.pointerId)
            },
            onPointerMove(event: PointerEvent<HTMLButtonElement>) {
                const active = drag.current
                if (active?.id !== event.pointerId) return
                setWidth(limitWidth(Math.round(active.start + event.clientX - active.x)))
            },
            onPointerUp(event: PointerEvent<HTMLButtonElement>) {
                const active = drag.current
                if (active?.id !== event.pointerId) return
                drag.current = null
                if (event.clientX === active.x) setWidth(active.previous)
                else save(limitWidth(Math.round(active.start + event.clientX - active.x)))
            },
            onPointerCancel: cancel,
            onLostPointerCapture: cancel,
            onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
                const start = surface.current?.getBoundingClientRect().width
                if (!start || drag.current || !['ArrowLeft', 'ArrowRight'].includes(event.key))
                    return
                event.preventDefault()
                save(limitWidth(Math.round(start) + (event.key === 'ArrowLeft' ? -20 : 20)))
            },
        },
    }
}
