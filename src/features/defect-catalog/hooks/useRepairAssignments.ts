import {useIsMutating} from '@tanstack/react-query'
import {useState} from 'react'
import {useController, useFormContext} from 'react-hook-form'

import type {CatalogItem} from '@/entities/catalog'
import {queryKeys} from '@/shared/api'

import type {DefectRuleFields} from '../model/defect-rule'
import {repairAssignmentRows} from '../utils/utils'

/** Ведёт выделение в таблице и меняет только черновик назначений дефекта. */
export function useRepairAssignments(repairs: CatalogItem[], blocked: boolean) {
    const {control} = useFormContext<DefectRuleFields>()
    const {field} = useController({control, name: 'repairJobIds'})
    const [selected, setSelected] = useState(new Set<string>())
    const saving = useIsMutating({mutationKey: queryKeys.catalogs.saveRepairWork}) > 0
    const rows = repairAssignmentRows(field.value, repairs)
    function toggle(code: string) {
        if (blocked) return
        const next = new Set(selected)
        if (!next.delete(code)) next.add(code)
        setSelected(next)
    }
    function remove(codes: Set<string>) {
        field.onChange(field.value.filter((code) => !codes.has(code)))
        setSelected(new Set([...selected].filter((code) => !codes.has(code))))
    }

    function afterDelete(works: CatalogItem[]) {
        const ids = new Set(works.map((item) => item.id))
        const removed = rows
            .filter((row) => row.workId !== undefined && ids.has(row.workId))
            .map((row) => row.code)
        if (removed.length) remove(new Set(removed))
    }

    return {
        codes: field.value,
        assign: field.onChange,
        selected,
        saving,
        rows,
        toggle,
        removeSelected: () => remove(selected),
        afterDelete,
    }
}
