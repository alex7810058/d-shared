import {zodResolver} from '@hookform/resolvers/zod'
import {useCallback, useMemo, useState} from 'react'
import {useForm} from 'react-hook-form'
import {toast} from 'sonner'

import type {CatalogItem} from '@/entities/catalog'
import {useDiagnosticParameterFilters} from '@/features/catalog-tree'

import {initialPositionsSchema, type DefectRuleFields} from '../model/defect-rule'
import {availableRuleParameters, selectedRuleLocators} from '../utils/utils'

export type RuleParameterPickerProps = {
    parameters: CatalogItem[]
    blocked: boolean
    firstOrdinal: number
    onAdd: (rows: DefectRuleFields['associations'][number]['locators']) => void
}

/** Хранит отметки в порядке выбора независимо от фильтров до закрытия справочника. */
export function useRuleParameterPicker({
    parameters,
    blocked,
    firstOrdinal,
    onAdd,
}: RuleParameterPickerProps) {
    const [search, setSearch] = useState('')
    const filters = useDiagnosticParameterFilters(parameters)
    const available = useMemo(() => availableRuleParameters(parameters), [parameters])
    const [selected, setSelected] = useState(new Set<number>())
    const toggle = useCallback((id: number, checked: boolean) => {
        setSelected((previous) => {
            const next = new Set(previous)
            if (checked) next.add(id)
            else next.delete(id)
            return next
        })
    }, [])
    const query = search.trim().toLocaleLowerCase()
    const matches = available.filter(
        ({id, name, referenceParameterName}) =>
            (name.toLocaleLowerCase().includes(query) ||
                referenceParameterName.toLocaleLowerCase().includes(query)) &&
            filters.matches(id),
    )
    const {
        register,
        control,
        handleSubmit,
        formState: {errors},
    } = useForm({
        defaultValues: {support: 1, element: 1, negated: false},
        resolver: zodResolver(initialPositionsSchema),
    })
    const add = handleSubmit(
        (positions) => {
            if (blocked || !selected.size) return
            const rows = selectedRuleLocators(available, selected, positions, firstOrdinal)
            if (!rows) {
                toast.warning('Справочник изменился. Откройте его заново и повторите выбор.')
                return
            }
            onAdd(rows)
        },
        ({support, element}) => toast.warning(support?.message ?? element?.message),
    )
    return {
        search,
        setSearch,
        filters,
        matches,
        selected,
        toggle,
        emptyText: filters.loading
            ? 'Загрузка справочника…'
            : available.length
              ? 'Ничего не найдено'
              : 'Нет доступных записей',
        canReset: Boolean(query) || filters.active,
        resetFilters: () => {
            setSearch('')
            filters.reset()
        },
        register,
        control,
        errors,
        add,
    }
}
