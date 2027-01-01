import {useLayoutEffect, useRef, useState} from 'react'

import type {SchemeKind} from '@/entities/aggregate'
import {useSchemeWidth} from '@/shared/lib/use-scheme-width'

/** Сопоставляет исходный размер рисунка с фактическим масштабом видимой схемы. */
export function useSchemeSurface(uid: number, kind: SchemeKind, image?: string) {
    const [size, setSize] = useState({image: '', width: 0, height: 0})
    const [surfaceSize, setSurfaceSize] = useState({width: 0, height: 0})
    const [failedImage, setFailedImage] = useState<string | null>(null)
    const surface = useRef<HTMLDivElement>(null)
    const defaultWidth = size.image === image && size.width > 0 ? size.width : undefined
    const {width, handle} = useSchemeWidth(`aggregate.${uid}.${kind}`, surface, defaultWidth)
    const ready = size.image === image && size.width > 0 && size.height > 0 && failedImage !== image
    useLayoutEffect(() => {
        const frame = surface.current
        if (!ready || !frame) return
        const measure = () => {
            const {width, height} = frame.getBoundingClientRect()
            setSurfaceSize({width, height})
        }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(frame)
        return () => observer.disconnect()
    }, [image, ready])
    return {size, surface, surfaceSize, failedImage, setFailedImage, setSize, width, handle, ready}
}
