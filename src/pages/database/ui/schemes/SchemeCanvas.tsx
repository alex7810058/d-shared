import {Grip, LoaderCircle} from 'lucide-react'
import {useEffect, useState} from 'react'

import type {Diagnosis} from '@/entities/diagnosis'
import {useSchemeWidth} from '@/shared/lib/use-scheme-width'
import {Button} from '@/shared/ui/button'
import {SchemeResizeHandle} from '@/shared/ui/scheme-resize-handle'
import {Textarea} from '@/shared/ui/textarea'

import type {useAggregateSchemes} from '../../hooks/useAggregateSchemes'
import {useSchemeCanvas} from '../../hooks/useSchemeCanvas'
import {schemeElements} from '../../utils/aggregate-schemes'
import {schemeCanvasPosition} from '../../utils/scheme-canvas'
import {textValue, type DraftItem} from '../../utils/utils'
import {SchemeArea} from './SchemeArea'

export function SchemeCanvas({
    image,
    widthKey,
    label,
    scheme,
    texts,
    selected,
    onSelect,
    onPlacement,
    onTextChange,
    onDraw,
    state,
    vibrations,
}: {
    image: string
    widthKey: string
    label: string
    scheme: 'functional' | 'cinematic'
    texts: DraftItem[]
    selected: string | null
    onSelect: (id: string) => void
    onPlacement: (id: string, placement: string) => void
    onTextChange?: (id: string, text: string) => void
    onDraw?: (placement: string) => void
    state: ReturnType<typeof useAggregateSchemes>
    vibrations?: Diagnosis['vibrations']
}) {
    const [imageSize, setImageSize] = useState<{width: number; height: number}>()
    const {surface, start, draw, selection, moving} = useSchemeCanvas(
        scheme,
        onPlacement,
        state.selectedItem,
        imageSize,
    )
    const [hiddenFrame, setHiddenFrame] = useState<string | null>(null)
    const defaultWidth = imageSize && imageSize.width * Math.min(1, 600 / imageSize.height)
    const {width, handle} = useSchemeWidth(widthKey, surface, defaultWidth)
    useEffect(() => {
        const dismiss = (event: PointerEvent) => {
            if (event.target instanceof Element && !event.target.closest('[data-scheme-text]'))
                setHiddenFrame(selected)
        }
        document.addEventListener('pointerdown', dismiss)
        return () => document.removeEventListener('pointerdown', dismiss)
    }, [selected])
    const [imageState, setImageState] = useState<'loading' | 'ready' | 'error'>('loading')
    const colors = {
        shaft: '#10B981',
        fulcrum: '#F59E0B',
        transmission: '#8B5CF6',
        supplement: '#EC4899',
        text: '#6B7280',
    }
    return (
        <div
            className={`relative inline-block max-w-[min(100%,66.6667vw)] align-top ${imageState === 'loading' ? 'min-h-[138px] min-w-[min(348px,100%)]' : ''}`}
        >
            <div ref={surface} className="relative inline-block max-w-full align-top">
                {/* Рисование на изображении дополняет создание пометки кнопкой. */}
                {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
                <img
                    src={image}
                    alt={label}
                    draggable={false}
                    className={`block h-auto max-w-full object-contain ${width === undefined ? 'max-h-[600px]' : ''} ${imageState === 'loading' ? 'invisible' : ''}`}
                    style={{width}}
                    onLoad={({currentTarget: {naturalWidth, naturalHeight}}) => {
                        if (naturalWidth && naturalHeight)
                            setImageSize({width: naturalWidth, height: naturalHeight})
                        setImageState('ready')
                    }}
                    onError={() => setImageState('error')}
                    onMouseDown={onDraw ? (event) => draw(event, onDraw) : undefined}
                />
                {selection && (
                    <div
                        aria-hidden="true"
                        className="pointer-events-none absolute border-2"
                        style={{
                            borderColor: colors[state.mode],
                            backgroundColor:
                                state.mode === 'text' ? 'transparent' : `${colors[state.mode]}33`,
                            left: `${selection.x}%`,
                            top: `${selection.y}%`,
                            width: `${selection.width}%`,
                            height: `${selection.height}%`,
                        }}
                    />
                )}
                {(['shaft', 'fulcrum', 'transmission', 'supplement'] as const).flatMap((mode) =>
                    schemeElements(state.unit, mode).map((item) => (
                        <SchemeArea
                            key={`${mode}:${item.id}`}
                            item={item}
                            mode={mode}
                            scheme={scheme}
                            imageSize={imageSize}
                            active={state.mode === mode && state.selected === item.id}
                            editable={!!onTextChange}
                            moving={
                                state.mode === mode && state.selected === item.id ? moving : null
                            }
                            select={() => state.selectArea(mode, item)}
                            start={start}
                            bearings={state.unit.bearings}
                            vertical={state.unit.name.includes('(В)')}
                            vibrations={vibrations}
                            saveNote={
                                onTextChange
                                    ? (offset) => state.changeNoteOffset(item.id, scheme, offset)
                                    : undefined
                            }
                        />
                    )),
                )}
                {texts.map((item) => {
                    const position = schemeCanvasPosition(item, scheme, imageSize)
                    if (!position) return null
                    const {rect, unit} =
                        moving && selected === item.id && moving.id === item.id
                            ? {rect: moving.rect, unit: '%' as const}
                            : position
                    const name = textValue(item.text) || 'Текст'
                    const active = item.id === selected && item.id !== hiddenFrame
                    return (
                        <div
                            key={item.id}
                            data-scheme-text
                            onPointerDown={() => setHiddenFrame(null)}
                            aria-label={`Область текста ${name}`}
                            className={`absolute ${active ? 'border-2 border-[#6B7280]' : ''}`}
                            style={{
                                left: `${rect.x}${unit}`,
                                top: `${rect.y}${unit}`,
                                width: imageSize
                                    ? (rect.width * imageSize.width) / 100
                                    : `${rect.width}${unit}`,
                                height: imageSize
                                    ? (rect.height * imageSize.height) / 100
                                    : `${rect.height}${unit}`,
                                color: textValue(item.color) || '#1f2937',
                                fontSize: Number(item.fontSize) || 14,
                            }}
                        >
                            {onTextChange ? (
                                <Textarea
                                    aria-label={
                                        active ? 'Текст на схеме' : `Текст на схеме ${name}`
                                    }
                                    value={textValue(item.text)}
                                    wrap="soft"
                                    className="field-sizing-fixed h-full min-h-0 w-full resize-none overflow-hidden rounded-none border-0 bg-transparent p-0 leading-tight shadow-none focus-visible:ring-0"
                                    style={{fontSize: 'inherit', color: 'inherit'}}
                                    onFocus={() => {
                                        setHiddenFrame(null)
                                        if (item.id !== selected) onSelect(item.id)
                                    }}
                                    onChange={(event) => onTextChange(item.id, event.target.value)}
                                />
                            ) : (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    className="h-full w-full justify-start overflow-hidden rounded-none p-0 text-left whitespace-pre-wrap"
                                    style={{fontSize: 'inherit', color: 'inherit'}}
                                    onClick={() => onSelect(item.id)}
                                >
                                    {name}
                                </Button>
                            )}
                            {active && onTextChange && (
                                <>
                                    <Button
                                        type="button"
                                        size="icon"
                                        variant="secondary"
                                        aria-label={`Переместить текст ${name}`}
                                        className="absolute -top-2.25 -left-2.25 z-10 size-3.5 cursor-move rounded-[3px] bg-gray-500 p-0 text-white hover:bg-gray-600"
                                        onMouseDown={(event) => start(event, item, false)}
                                    >
                                        <Grip className="size-2" />
                                    </Button>
                                    {(
                                        [
                                            [
                                                'tl',
                                                'верхний левый',
                                                '-top-1 -left-1 cursor-nwse-resize',
                                            ],
                                            [
                                                'tr',
                                                'верхний правый',
                                                '-top-1 -right-1 cursor-nesw-resize',
                                            ],
                                            [
                                                'bl',
                                                'нижний левый',
                                                '-bottom-1 -left-1 cursor-nesw-resize',
                                            ],
                                        ] as const
                                    ).map(([corner, title, position]) => (
                                        <Button
                                            key={corner}
                                            type="button"
                                            size="icon"
                                            variant="outline"
                                            aria-label={`Изменить ${title} угол текста ${name}`}
                                            className={`absolute size-3 rounded-sm p-0 ${position}`}
                                            onMouseDown={(event) => start(event, item, corner)}
                                        />
                                    ))}
                                    <Button
                                        type="button"
                                        size="icon"
                                        variant="outline"
                                        aria-label={`Изменить размер области ${name}`}
                                        className="absolute -right-1 -bottom-1 size-3 cursor-nwse-resize rounded-sm p-0"
                                        onMouseDown={(event) => start(event, item, true)}
                                    ></Button>
                                </>
                            )}
                        </div>
                    )
                })}
                {imageState === 'ready' && <SchemeResizeHandle {...handle} />}
            </div>
            {imageState === 'loading' && (
                <output
                    aria-label="Загрузка изображения схемы"
                    className="pointer-events-none absolute top-0 left-0 flex h-34.5 w-87 max-w-full items-center justify-center bg-[#f8f9fa] text-[#9ca3af]"
                >
                    <LoaderCircle
                        aria-hidden="true"
                        className="size-8 animate-spin motion-reduce:animate-none"
                    />
                </output>
            )}
            {imageState === 'error' && <p role="alert">Не удалось отобразить изображение схемы.</p>}
        </div>
    )
}
