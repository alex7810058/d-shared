import {useEffect, useRef, useState} from 'react'

import type {PendingSchemeImage} from '../model/schemes'
import {validateSchemeSvg} from '../utils/scheme-image-upload'

/** Загружает изображение, управляет масштабированием и отменяет устаревшие callbacks. */
export function useSchemeImageUpload(
    onChange: (value: string) => void,
    onPendingChange?: (pending: boolean) => void,
) {
    const [pending, setPending] = useState<PendingSchemeImage | null>(null)
    const [error, setError] = useState('')
    const generation = useRef(0)
    useEffect(
        () => () => {
            generation.current++
            onPendingChange?.(false)
        },
        [onPendingChange],
    )
    const upload = (file: File | undefined) => {
        if (!file) return
        const current = ++generation.current
        if (
            ![
                'image/png',
                'image/jpeg',
                'image/webp',
                'image/gif',
                'image/svg+xml',
                'image/bmp',
            ].includes(file.type)
        ) {
            setError('Выберите изображение PNG, JPEG, WebP, GIF, SVG или BMP.')
            onPendingChange?.(false)
            return
        }
        onPendingChange?.(true)
        setError('')
        const reader = new FileReader()
        reader.onerror = () => {
            if (current === generation.current) {
                setError('Не удалось прочитать изображение.')
                onPendingChange?.(false)
            }
        }
        reader.onload = () => {
            if (current !== generation.current) return
            if (typeof reader.result !== 'string') {
                setError('Не удалось прочитать изображение.')
                onPendingChange?.(false)
                return
            }
            const url = reader.result
            if (file.type === 'image/svg+xml') {
                try {
                    validateSchemeSvg(url)
                    onChange(url)
                } catch {
                    setError('Не удалось открыть изображение.')
                }
                onPendingChange?.(false)
                return
            }
            const img = new Image()
            img.onerror = () => {
                if (current === generation.current) {
                    setError('Не удалось открыть изображение.')
                    onPendingChange?.(false)
                }
            }
            img.onload = () => {
                if (current !== generation.current) return
                if (img.naturalWidth > 800 || img.naturalHeight > 600)
                    setPending({
                        url,
                        width: img.naturalWidth,
                        height: img.naturalHeight,
                        mime: file.type,
                    })
                else {
                    onChange(url)
                    onPendingChange?.(false)
                }
            }
            img.src = url
        }
        reader.readAsDataURL(file)
    }
    const scale = () => {
        if (!pending) return
        const current = ++generation.current
        const img = new Image()
        img.onerror = () => {
            if (current === generation.current) {
                setError('Не удалось уменьшить изображение.')
                setPending(null)
                onPendingChange?.(false)
            }
        }
        img.onload = () => {
            if (current !== generation.current) return
            const factor = Math.min(800 / pending.width, 600 / pending.height)
            const canvas = document.createElement('canvas')
            canvas.width = Math.max(1, Math.floor(pending.width * factor))
            canvas.height = Math.max(1, Math.floor(pending.height * factor))
            const context = canvas.getContext('2d')
            if (!context) {
                setError('Не удалось уменьшить изображение.')
                setPending(null)
                onPendingChange?.(false)
                return
            }
            try {
                context.drawImage(img, 0, 0, canvas.width, canvas.height)
                onChange(
                    canvas.toDataURL(
                        pending.mime === 'image/jpeg' ? 'image/jpeg' : 'image/png',
                        0.95,
                    ),
                )
                setPending(null)
                onPendingChange?.(false)
            } catch {
                setError('Не удалось уменьшить изображение.')
                setPending(null)
                onPendingChange?.(false)
            }
        }
        img.src = pending.url
    }

    const cancel = () => {
        generation.current++
        setPending(null)
        onPendingChange?.(false)
    }
    const remove = () => {
        cancel()
        onChange('')
    }
    return {pending, error, upload, scale, cancel, remove}
}
