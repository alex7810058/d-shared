import {Button} from '@/shared/ui/button'
import {SegmentedControl} from '@/shared/ui/segmented-control'

import {useAggregateSchemes} from '../../hooks/useAggregateSchemes'
import type {AggregateSchemesProps} from '../../model/schemes'
import {schemeImage} from '../../utils/aggregate-schemes'
import {SchemeElementList} from './SchemeElementList'
import {SchemeImageControls} from './SchemeImageControls'
import {SchemePanel} from './SchemePanel'
import {SchemeTextSettings} from './SchemeTextSettings'

export function AggregateSchemes(props: AggregateSchemesProps) {
    const state = useAggregateSchemes(props)
    const image = schemeImage(props.unit, state.scheme, props.images)
    return (
        <section aria-label="Схемы агрегата" className="p-4">
            <div className="flex flex-wrap items-start gap-4">
                <SegmentedControl
                    aria-label="Схемы"
                    options={[
                        {value: 'functional', label: 'Функциональная'},
                        {value: 'cinematic', label: 'Кинематическая'},
                    ]}
                    value={state.scheme}
                    onValueChange={(value) => state.update('dbScheme', value)}
                    className="w-fit max-w-full min-w-0"
                >
                    {(['functional', 'cinematic'] as const).map((kind) => (
                        <SchemePanel key={kind} kind={kind} {...props} state={state} />
                    ))}
                </SegmentedControl>
                <SchemeElementList
                    {...state}
                    editable={!!props.onChange}
                    controls={
                        image && props.onImageChange ? (
                            <div className="space-y-2">
                                <Button
                                    type="button"
                                    disabled={!state.selectedItem || !props.onChange}
                                    className="h-6 w-39 rounded bg-[#9ca3af] px-3 text-xs font-semibold text-white hover:bg-[#87909e] disabled:opacity-100"
                                    onClick={() => {
                                        if (state.selectedItem)
                                            state.changePlacement(
                                                state.scheme,
                                                state.selectedItem.id,
                                                null,
                                            )
                                    }}
                                >
                                    Сбросить область
                                </Button>
                                <SchemeImageControls
                                    key={props.revision}
                                    image={image}
                                    onChange={(value) => state.changeImage(state.scheme, value)}
                                    onPendingChange={props.onImagePendingChange}
                                />
                            </div>
                        ) : image && state.selectedItem && props.onChange ? (
                            <Button
                                variant="outline"
                                onClick={() =>
                                    state.changePlacement(
                                        state.scheme,
                                        state.selectedItem!.id,
                                        null,
                                    )
                                }
                            >
                                Сбросить область
                            </Button>
                        ) : null
                    }
                />
                {state.selectedText && props.onChange && (
                    <SchemeTextSettings item={state.selectedText} patchText={state.patchText} />
                )}
            </div>
        </section>
    )
}
