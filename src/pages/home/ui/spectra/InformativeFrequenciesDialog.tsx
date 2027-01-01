import {useState, type ReactNode} from 'react'

import type {SpectraEntry} from '@/features/measurement-selection'
import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'

import {useInformativeFrequencies} from '../../hooks/useInformativeFrequencies'
import type {BearingHarmonicKind} from '../../utils/bearing-harmonics'

const rotationMultiples = [0.4, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8]
const bearingFrequencyNames = [
    ['outer', 'Наружная обойма'],
    ['inner', 'Внутренняя обойма'],
    ['rollers', 'Тела качения'],
    ['separator', 'Сепаратор'],
    ['journal', 'Опорные вкладыши'],
    ['thrust', 'Упорные вкладыши'],
] as const satisfies ReadonlyArray<readonly [BearingHarmonicKind, string]>
const formatNumber = new Intl.NumberFormat('ru-RU', {
    useGrouping: false,
    maximumFractionDigits: 3,
})
const formatMultiple = new Intl.NumberFormat('ru-RU', {minimumFractionDigits: 1})
const readoutClass = 'h-7 bg-gray-5 px-2 text-sm tabular-nums'
const pairClass =
    'grid min-w-0 grid-cols-[minmax(0,1fr)_var(--frequency-value-width,5.25rem)] items-center gap-2 text-sm'

/** Показывает расчётные частоты опоры и полный набор полей окна Legacy. */
export function InformativeFrequenciesDialog({
    entry,
    onOpenChange,
    onCloseAutoFocus,
}: {
    entry: SpectraEntry
    onOpenChange: (open: boolean) => void
    onCloseAutoFocus?: (event: Event) => void
}) {
    const {
        f0,
        point,
        mechanics,
        mechanicsUnavailable,
        bearings,
        bearingFrequencies,
        selectedBearing,
        selectBearing,
        loadingBearings,
        failedBearings,
        failedCatalog,
    } = useInformativeFrequencies(entry)

    return (
        <Dialog open onOpenChange={onOpenChange}>
            <DialogContent
                className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-3 p-4 sm:max-w-176"
                onCloseAutoFocus={onCloseAutoFocus}
            >
                <DialogHeader>
                    <DialogTitle className="-mx-4 -mt-4 min-h-14 py-2">
                        Информативные частоты, Гц
                    </DialogTitle>
                    <DialogDescription className="sr-only">{entry.aggregateName}</DialogDescription>
                </DialogHeader>

                <div className="grid gap-3 overflow-auto px-1 pb-1 sm:grid-cols-[7.75rem_minmax(0,1fr)_minmax(0,1.15fr)]">
                    <FrequencyGroup
                        name="Кратные [i × F₀]"
                        className="[--frequency-value-width:4.25rem] sm:row-span-2 [&>legend]:text-xs [&>legend]:whitespace-nowrap"
                    >
                        {rotationMultiples.map((multiple) => (
                            <FrequencyField
                                key={multiple}
                                name={formatMultiple.format(multiple)}
                                value={f0 === undefined ? undefined : multiple * f0}
                            />
                        ))}
                    </FrequencyGroup>

                    <div className="grid min-w-0 gap-3">
                        <div className="grid gap-1.5 pt-1.5">
                            <FrequencyField name="Опора" value={point > 0 ? point : undefined} />
                            <FrequencyField name="F₀" value={f0} />
                            <FrequencyField name="Zмуф × F₀" />
                        </div>
                        <FrequencyGroup name="Лопатки">
                            <EmptyList name="Список лопаток" />
                            <FrequencyField name="Nл × F₀" />
                            <FrequencyField name="Nл/3 × F₀" />
                        </FrequencyGroup>
                    </div>

                    <FrequencyGroup name="Подшипники">
                        {bearings.length > 1 ? (
                            <Select value={selectedBearing?.id} onValueChange={selectBearing}>
                                <SelectTrigger
                                    aria-label="Подшипник"
                                    className="h-7 w-full text-sm"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {bearings.map(({id, name}, index) => (
                                        <SelectItem key={id} value={id}>
                                            {name || `Подшипник ${index + 1}`}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        ) : (
                            <Input
                                aria-label="Подшипник"
                                className={readoutClass}
                                value={selectedBearing?.name ?? ''}
                                readOnly
                                tabIndex={-1}
                                aria-busy={loadingBearings}
                            />
                        )}
                        {bearingFrequencyNames.map(([kind, name]) => (
                            <FrequencyField
                                key={kind}
                                name={name}
                                value={bearingFrequencies.get(kind)}
                            />
                        ))}
                        {loadingBearings && (
                            <output className="text-muted-foreground text-xs">
                                Загрузка параметров подшипников…
                            </output>
                        )}
                        {failedBearings && (
                            <p className="text-muted-foreground text-xs">
                                Параметры подшипников недоступны.
                            </p>
                        )}
                        {failedCatalog && (
                            <p className="text-muted-foreground text-xs">
                                Каталог подшипников недоступен.
                            </p>
                        )}
                    </FrequencyGroup>

                    <FrequencyGroup name="Валы">
                        {mechanicsUnavailable && (
                            <output className="text-muted-foreground text-xs">
                                Конфигурация валов и передач недоступна.
                            </output>
                        )}
                        <FrequencyField name="Ведущий" value={mechanics?.drivingShaftHz} />
                        <LinkedFrequencyList name="Ведомые" rows={mechanics?.drivenShafts ?? []} />
                    </FrequencyGroup>

                    <FrequencyGroup name="Зубчатые зацепления">
                        <LinkedFrequencyList
                            name="Ведущие шестерни"
                            rows={mechanics?.drivingGears ?? []}
                        />
                        <FrequencyField name="Ведомая шест." value={mechanics?.drivenGearHz} />
                    </FrequencyGroup>
                </div>

                <DialogFooter className="sm:justify-center">
                    <DialogClose asChild>
                        <Button type="button" className="min-w-24">
                            ОК
                        </Button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

function FrequencyField({name, value}: {name: string; value?: number}) {
    return (
        <Label className={pairClass}>
            <span>{name}</span>
            <Input
                className={readoutClass}
                value={value === undefined ? '' : formatNumber.format(value)}
                readOnly
                tabIndex={-1}
            />
        </Label>
    )
}

function FrequencyGroup({
    name,
    children,
    className = '',
}: {
    name: string
    children: ReactNode
    className?: string
}) {
    return (
        <fieldset className={`border-gray-10 min-w-0 rounded border px-2 pb-2 ${className}`}>
            <legend className="px-1 text-sm font-medium">{name}</legend>
            <div className="grid gap-1.5 pt-1">{children}</div>
        </fieldset>
    )
}

function EmptyList({name}: {name: string}) {
    return <ul aria-label={name} className="border-input bg-gray-5 min-h-11 rounded-md border" />
}

function LinkedFrequencyList({
    name,
    rows,
}: {
    name: string
    rows: {id: string; label: string; frequencyHz?: number}[]
}) {
    const [selectedId, setSelectedId] = useState<string>()
    const selected = rows.find(({id}) => id === selectedId) ?? rows[0]
    return (
        <div className="grid gap-1">
            <span className="text-sm">{name}</span>
            <div className={pairClass}>
                {selected ? (
                    <ul
                        aria-label={name}
                        className="border-input bg-gray-5 max-h-24 min-h-11 overflow-auto rounded-md border"
                    >
                        {rows.map(({id, label}) => (
                            <li key={id}>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="xs"
                                    aria-pressed={id === selected.id}
                                    onClick={() => setSelectedId(id)}
                                    className={`h-auto min-h-6 w-full justify-start px-1.5 py-0.5 text-left text-sm font-normal whitespace-normal ${id === selected.id ? 'bg-blue-20 hover:bg-blue-20' : 'hover:bg-accent-10'}`}
                                >
                                    {label}
                                </Button>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <EmptyList name={name} />
                )}
                <Input
                    aria-label={`Частота: ${name}`}
                    className={readoutClass}
                    value={
                        selected?.frequencyHz === undefined
                            ? ''
                            : formatNumber.format(selected.frequencyHz)
                    }
                    readOnly
                    tabIndex={-1}
                />
            </div>
        </div>
    )
}
