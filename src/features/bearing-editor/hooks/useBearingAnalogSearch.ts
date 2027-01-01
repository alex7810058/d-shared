import {useMemo, useState, type FormEvent} from 'react'
import {useForm, useWatch} from 'react-hook-form'

import {
    findBearingAnalogs,
    readBearingAnalogFilter,
    type BearingAnalogItem,
    type BearingAnalogKey,
    type BearingAnalogSource,
    type BearingAnalogValues,
} from '../model/bearing-analog-search'
import type {BearingKind} from '../model/types'

const initialValues: BearingAnalogValues = {
    enabled: {
        d_in_mm: true,
        d_out_mm: true,
        journal_pad_cnt: true,
        radial_clearance_mm: true,
        thrust_pad_cnt: true,
        axial_clearance_mm: true,
    },
    values: {},
}

/** Обновляет выдачу сразу при изменении класса, условий или списка моделей. */
export function useBearingAnalogSearch(
    items: readonly BearingAnalogItem[],
    source: BearingAnalogSource,
) {
    const [kind, setSelectedKind] = useState<BearingKind>('rolling')
    const [badInputs, setBadInputs] = useState<ReadonlySet<BearingAnalogKey>>(() => new Set())
    const {control, register, setValue} = useForm<BearingAnalogValues>({
        defaultValues: initialValues,
    })
    const enabled = useWatch({control, name: 'enabled'})
    const values = useWatch({control, name: 'values'})
    const {criteria, invalidKey} = useMemo(
        () => readBearingAnalogFilter(kind, {enabled, values}, source),
        [kind, enabled, values, source],
    )
    const hasInvalidInput = !!invalidKey || [...badInputs].some((key) => enabled[key])
    const results = useMemo(
        () => (hasInvalidInput ? [] : findBearingAnalogs(items, kind, criteria, source)),
        [items, kind, criteria, hasInvalidInput, source],
    )

    function setKind(nextKind: BearingKind) {
        if (nextKind === kind) return
        setBadInputs(new Set())
        setSelectedKind(nextKind)
    }

    function isInvalid(key: BearingAnalogKey) {
        return key === invalidKey || (!!enabled[key] && badInputs.has(key))
    }

    function updateBadInput(key: BearingAnalogKey, badInput: boolean) {
        setBadInputs((current) => {
            if (current.has(key) === badInput) return current
            const next = new Set(current)
            if (badInput) next.add(key)
            else next.delete(key)
            return next
        })
    }

    function registerValue(key: BearingAnalogKey) {
        const {onChange, ...field} = register(`values.${key}`)
        return {
            ...field,
            onInput(event: FormEvent<HTMLInputElement>) {
                // При незавершённом вводе value может остаться пустым и onChange не сработает.
                updateBadInput(key, event.currentTarget.validity.badInput)
                void onChange(event)
            },
        }
    }

    function pasteValue(key: BearingAnalogKey, value: string) {
        updateBadInput(key, false)
        setValue(`values.${key}`, value)
    }

    return {
        kind,
        setKind,
        enabled,
        registerValue,
        pasteValue,
        setValue,
        isInvalid,
        results,
        resultsKey: JSON.stringify([kind, criteria, hasInvalidInput]),
    }
}
