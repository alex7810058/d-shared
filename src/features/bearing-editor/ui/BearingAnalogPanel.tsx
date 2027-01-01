import {useId} from 'react'

import {Checkbox} from '@/shared/ui/checkbox'
import {Input} from '@/shared/ui/input'
import {SegmentedControl} from '@/shared/ui/segmented-control'

import {useBearingAnalogSearch} from '../hooks/useBearingAnalogSearch'
import {analogFields, type BearingAnalogItem} from '../model/bearing-analog-search'
import {isClearance} from '../model/geometry-fields'
import {numericKeyDown, numericPaste} from '../utils/numeric-input'
import {BearingAnalogResults} from './BearingAnalogResults'

/** Показывает условия и живую выдачу аналогов для переданного списка моделей. */
export function BearingAnalogPanel({
    items,
    source,
    onClose,
    onSelect,
}: {
    items: readonly BearingAnalogItem[]
    onSelect: (item: BearingAnalogItem) => void
} & ({source: 'catalog'; onClose: () => void} | {source: 'configuration'; onClose?: never})) {
    const id = useId()
    const search = useBearingAnalogSearch(items, source)

    return (
        <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(16rem,1fr)_minmax(0,1.3fr)]">
            <div className="space-y-2">
                <SegmentedControl
                    aria-label="Класс подшипников для поиска"
                    value={search.kind}
                    onValueChange={search.setKind}
                    options={[
                        {value: 'rolling', label: 'Качения'},
                        {value: 'slide', label: 'Скольжения'},
                    ]}
                />
                {analogFields[search.kind].map(({title, fields}) => (
                    <section
                        key={title}
                        aria-label={title || undefined}
                        className={title ? 'space-y-2 border-l-2 pl-3' : 'space-y-2'}
                    >
                        {title && <h4 className="font-semibold">{title}</h4>}
                        {fields.map(([key, label]) => {
                            const fieldId = `${id}-${key}`
                            const invalid = search.isInvalid(key)
                            return (
                                <div key={key}>
                                    <div className="flex items-center gap-2">
                                        <Checkbox
                                            aria-label={`Учитывать ${label}`}
                                            checked={!!search.enabled[key]}
                                            onCheckedChange={(checked) =>
                                                search.setValue(`enabled.${key}`, checked === true)
                                            }
                                        />
                                        <label htmlFor={fieldId} className="flex-1 text-sm">
                                            {label}
                                        </label>
                                        <Input
                                            id={fieldId}
                                            type="number"
                                            step={isClearance(key) ? 0.01 : 1}
                                            className="h-9 w-24"
                                            placeholder="0"
                                            disabled={!search.enabled[key]}
                                            aria-invalid={invalid || undefined}
                                            aria-describedby={
                                                invalid ? `${fieldId}-error` : undefined
                                            }
                                            onKeyDown={numericKeyDown}
                                            onPaste={(event) =>
                                                numericPaste(event, (value) =>
                                                    search.pasteValue(key, value),
                                                )
                                            }
                                            {...search.registerValue(key)}
                                        />
                                    </div>
                                    {invalid && (
                                        <p
                                            id={`${fieldId}-error`}
                                            className="text-critical-text text-right text-xs"
                                        >
                                            Проверьте число
                                        </p>
                                    )}
                                </div>
                            )
                        })}
                    </section>
                ))}
            </div>
            <BearingAnalogResults
                key={search.resultsKey}
                results={search.results}
                onClose={onClose}
                onSelect={onSelect}
            />
        </div>
    )
}
