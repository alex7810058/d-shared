import {useId, useMemo} from 'react'

import {
    type CatalogItem,
    diagnosticParameterTargets,
    diagnosticParameterTypes,
} from '@/entities/catalog'
import {Button} from '@/shared/ui/button'
import {Label} from '@/shared/ui/label'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'

import {useCatalogFilter} from '../hooks/useCatalogFilter'
import {useParameterRuleTargets} from '../hooks/useParameterRuleTargets'
import {parameterFilterFacets} from '../model/parameter-rule-targets'

const requiredTargets = diagnosticParameterTargets
    .filter(({value}) => value === '5' || value === '8')
    .map(({label}) => label)
const legacyTypeCodes = new Set(['1', '2', '4', '5', '6', '7', '8', '9', '10', '11'])
// Храним прежние значения фильтра, а в списке показываем подписи legacy.
const typeOptions = diagnosticParameterTypes
    .filter(({value}) => legacyTypeCodes.has(value))
    .map(({label, displayLabel}) => ({value: label, label: displayLabel}))

/** Готовит варианты фильтров и проверяет выбранные условия по записям каталога. */
export function useDiagnosticParameterFilters(items: readonly CatalogItem[], storageKey?: string) {
    const [savedType, setType] = useCatalogFilter(storageKey && `${storageKey}.type`)
    const [target, setTarget] = useCatalogFilter(storageKey && `${storageKey}.target`)
    const type = typeOptions.some(({value}) => value === savedType) ? savedType : ''
    const rules = useParameterRuleTargets(items.length > 0, Boolean(target))
    const facets = useMemo(
        () => parameterFilterFacets(items, rules.targets),
        [items, rules.targets],
    )
    const options = useMemo(() => {
        const values = Array.from(facets.values())
        const unique = (labels: string[]) =>
            [...new Set(labels.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'))
        return {
            type: typeOptions,
            target: unique([
                ...requiredTargets,
                ...values.flatMap(({targets}) => [...targets]),
            ]).map((label) => ({value: label, label})),
        }
    }, [facets])
    return {
        type,
        target,
        setType,
        setTarget,
        options,
        loading: rules.loading,
        active: Boolean(type || target),
        matches: (id: number) => {
            const value = facets.get(id)
            return (!type || value?.type === type) && (!target || value?.targets.has(target))
        },
        reset: () => {
            setType('')
            setTarget('')
        },
    }
}

export function DiagnosticParameterFilters({
    filters,
    canReset,
    onReset,
}: {
    filters: ReturnType<typeof useDiagnosticParameterFilters>
    canReset: boolean
    onReset: () => void
}) {
    return (
        <div className="@container space-y-2">
            <div className="grid gap-2 @min-[24rem]:grid-cols-2">
                <FacetSelect
                    label="Тип параметра"
                    value={filters.type}
                    options={filters.options.type}
                    onChange={filters.setType}
                />
                <FacetSelect
                    label="Целевой элемент"
                    value={filters.target}
                    options={filters.options.target}
                    onChange={filters.setTarget}
                />
            </div>
            {canReset && (
                <div className="flex justify-end">
                    <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        className="catalog-action-outline border-2 text-xs"
                        onClick={onReset}
                    >
                        Сбросить фильтры
                    </Button>
                </div>
            )}
        </div>
    )
}

function FacetSelect({
    label,
    value,
    options,
    onChange,
}: {
    label: string
    value: string
    options: {value: string; label: string}[]
    onChange: (value: string) => void
}) {
    const id = useId()
    const selectedLabel =
        options.find((option) => option.value === value)?.label ?? (value || label)
    return (
        <div className="min-w-0">
            <Label htmlFor={id} className="sr-only">
                {label}
            </Label>
            <Select
                value={value ? `value:${value}` : 'all'}
                onValueChange={(next) => onChange(next === 'all' ? '' : next.slice(6))}
            >
                <SelectTrigger
                    id={id}
                    title={selectedLabel}
                    className="catalog-field h-8 w-full gap-1 *:data-[slot=select-value]:block *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:truncate"
                >
                    <SelectValue>{selectedLabel}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Все</SelectItem>
                    {options.map(({value, label}) => (
                        <SelectItem key={value} value={`value:${value}`}>
                            {label}
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
        </div>
    )
}
