import {useEffect, useLayoutEffect, useRef, useState} from 'react'

import {schemeNoteOffset} from '@/entities/aggregate'

import type {SchemeKind} from '../model/schemes'
import type {DraftItem} from '../utils/utils'

type Offset = {dx: number; dy: number}

/** Управляет положением выноски и освобождает обработчики после перетаскивания. */
export function useFulcrumNote(
    item: DraftItem,
    scheme: SchemeKind,
    save?: (offset: Offset) => void,
    imageWidth?: number,
) {
    const ref = useRef<HTMLButtonElement>(null)
    const cleanup = useRef<(() => void) | null>(null)
    const offset = schemeNoteOffset(item, scheme)
    const [temporary, setTemporary] = useState<{offset: Offset; pending: boolean} | null>(null)
    const [size, setSize] = useState({width: 0, height: 0, noteWidth: 0, noteHeight: 0})
    const [bounds, setBounds] = useState<{
        left: number
        top: number
        width: number
        height: number
    }>()
    useLayoutEffect(() => {
        const note = ref.current
        const area = note?.parentElement
        if (!area || !note) return
        const surface = area.parentElement
        const measure = () => {
            const rect = area.getBoundingClientRect()
            const frame = surface?.getBoundingClientRect()
            if (frame?.width && frame.height && imageWidth) {
                setBounds({
                    left: rect.left - frame.left + area.clientLeft,
                    top: rect.top - frame.top + area.clientTop,
                    width: frame.width,
                    height: frame.height,
                })
            }
            setSize({
                width: rect.width,
                height: rect.height,
                noteWidth: note.offsetWidth,
                noteHeight: note.offsetHeight,
            })
        }
        measure()
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
        observer?.observe(area)
        observer?.observe(note)
        if (surface) observer?.observe(surface)
        window.addEventListener('resize', measure)
        return () => {
            observer?.disconnect()
            window.removeEventListener('resize', measure)
        }
    }, [item.placement, scheme, imageWidth])
    useEffect(() => () => cleanup.current?.(), [])
    useEffect(() => {
        if (
            temporary?.pending &&
            temporary.offset.dx === offset.dx &&
            temporary.offset.dy === offset.dy
        ) {
            // Черновик подтвердил смещение выноски.
            // oxlint-disable-next-line react/set-state-in-effect
            setTemporary(null)
        }
    }, [temporary, offset.dx, offset.dy])
    const current = temporary?.offset ?? offset
    const scale = bounds && imageWidth ? bounds.width / imageWidth : 1
    const start = (event: React.MouseEvent) => {
        if (event.button !== 0 || !save) return
        event.preventDefault()
        event.stopPropagation()
        const x = event.clientX,
            y = event.clientY
        let next = current
        let changed = false
        const move = (e: MouseEvent) => {
            next = {
                dx: current.dx + (e.clientX - x) / scale,
                dy: current.dy + (e.clientY - y) / scale,
            }
            changed = next.dx !== current.dx || next.dy !== current.dy
            setTemporary({offset: next, pending: false})
        }
        const stop = () => {
            cleanup.current?.()
            cleanup.current = null
            if (changed) {
                setTemporary({offset: next, pending: true})
                save(next)
            } else setTemporary(null)
        }
        cleanup.current?.()
        cleanup.current = () => {
            window.removeEventListener('mousemove', move)
            window.removeEventListener('mouseup', stop)
        }
        window.addEventListener('mousemove', move)
        window.addEventListener('mouseup', stop)
    }
    const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
    const {noteWidth, noteHeight} = size
    const desiredX = size.width + 4 + current.dx * scale
    const desiredY = -2 + current.dy * scale
    const noteX = bounds
        ? clamp(desiredX + bounds.left, 0, bounds.width - noteWidth) - bounds.left
        : desiredX
    const noteY = bounds
        ? clamp(desiredY + bounds.top, 0, bounds.height - noteHeight) - bounds.top
        : desiredY
    return {
        ref,
        start,
        style: bounds
            ? {left: noteX, top: noteY}
            : {left: `calc(100% + ${4 + current.dx}px)`, top: `${-2 + current.dy}px`},
        line: {
            x1: size.width / 2,
            y1: size.height / 2,
            x2: clamp(size.width / 2, noteX, noteX + noteWidth),
            y2: clamp(size.height / 2, noteY, noteY + noteHeight),
        },
    }
}
