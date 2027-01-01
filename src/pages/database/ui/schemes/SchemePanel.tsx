import {LoaderCircle} from 'lucide-react'

import {TabsContent} from '@/shared/ui/tabs'

import type {useAggregateSchemes} from '../../hooks/useAggregateSchemes'
import type {AggregateSchemesProps, SchemeKind} from '../../model/schemes'
import {schemeImage} from '../../utils/aggregate-schemes'
import {SchemeCanvas} from './SchemeCanvas'
import {SchemeImageControls} from './SchemeImageControls'

export function SchemePanel({
    kind,
    unit,
    revision,
    standardNodeId,
    images,
    imageStatus = 'ready',
    onChange,
    onImageChange,
    onImagePendingChange,
    state,
    vibrations,
}: AggregateSchemesProps & {
    kind: SchemeKind
    state: ReturnType<typeof useAggregateSchemes>
}) {
    const image = schemeImage(unit, kind, images)
    const label = kind === 'functional' ? 'Функциональная схема' : 'Кинематическая схема'
    const owner = standardNodeId ? `standard.${standardNodeId}` : `aggregate.${unit.id}`
    const widthKey = `${owner}.${kind}`
    return (
        <TabsContent value={kind} className="w-fit max-w-full">
            {imageStatus === 'loading' ? (
                <output
                    aria-label="Загрузка изображения схемы"
                    className="flex h-34.5 w-87 max-w-full items-center justify-center bg-[#f8f9fa] text-[#9ca3af]"
                >
                    <LoaderCircle
                        aria-hidden="true"
                        className="size-8 animate-spin motion-reduce:animate-none"
                    />
                </output>
            ) : image ? (
                <SchemeCanvas
                    key={`${widthKey}:${image}`}
                    widthKey={widthKey}
                    image={image}
                    label={label}
                    scheme={kind}
                    texts={state.texts}
                    selected={state.mode === 'text' ? state.selected : null}
                    state={state}
                    vibrations={vibrations}
                    onDraw={
                        onChange && (state.mode === 'text' || state.selectedItem)
                            ? (placement) =>
                                  state.selectedItem
                                      ? state.changePlacement(
                                            kind,
                                            state.selectedItem.id,
                                            placement,
                                        )
                                      : state.addText(placement)
                            : undefined
                    }
                    onTextChange={onChange ? state.changeText : undefined}
                    onSelect={state.selectText}
                    onPlacement={(id, placement) => state.changePlacement(kind, id, placement)}
                />
            ) : imageStatus === 'error' ? null : !onImageChange ? (
                <p className="text-muted-foreground flex min-h-20 items-center justify-center text-sm">
                    Изображение отсутствует
                </p>
            ) : null}
            {imageStatus === 'ready' && onImageChange && !image && (
                <SchemeImageControls
                    key={revision}
                    image={image}
                    onChange={(value) => state.changeImage(kind, value)}
                    onPendingChange={onImagePendingChange}
                />
            )}
        </TabsContent>
    )
}
