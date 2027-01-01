import {useRef, useState, type PointerEvent} from 'react'

/** Перемещает окно за заголовок, удерживая его в пределах рабочей области. */
export function useCheckResultsDrag() {
    const [position, setPosition] = useState<{left: number; top: number}>()
    const content = useRef<HTMLDivElement>(null)
    const drag = useRef<{id: number; x: number; y: number} | null>(null)
    return {
        content,
        position,
        handle: {
            onPointerDown(event: PointerEvent<HTMLHeadingElement>) {
                if (event.button !== 0 || !event.isPrimary || !content.current) return
                const rect = content.current.getBoundingClientRect()
                drag.current = {
                    id: event.pointerId,
                    x: event.clientX - rect.left,
                    y: event.clientY - rect.top,
                }
                event.currentTarget.setPointerCapture(event.pointerId)
            },
            onLostPointerCapture() {
                drag.current = null
            },
            onPointerMove(event: PointerEvent<HTMLHeadingElement>) {
                const start = drag.current
                if (!start || event.pointerId !== start.id || !content.current) return
                const {offsetWidth, offsetHeight} = content.current
                setPosition({
                    left: Math.max(
                        0,
                        Math.min(event.clientX - start.x, window.innerWidth - offsetWidth),
                    ),
                    top: Math.max(
                        0,
                        Math.min(event.clientY - start.y, window.innerHeight - offsetHeight),
                    ),
                })
            },
        },
    }
}
