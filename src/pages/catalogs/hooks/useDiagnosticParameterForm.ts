import {useMemo} from 'react'
import {useForm} from 'react-hook-form'

import {
    findParameterExpressionError,
    parameterName,
    parameterRuntimeId,
    type CatalogItem,
} from '@/entities/catalog'

import {
    initialParameterDraft,
    type ParameterDraft,
    type ParameterEdit,
} from '../model/diagnostic-parameter-draft'
import type {ParameterFormulaField} from '../model/diagnostic-parameter-fields'

/** Настраивает форму ДП и управляет проверкой формул, включая центр диапазона среднего. */
export function useDiagnosticParameterForm(entry: ParameterEdit, catalog: CatalogItem[]) {
    const {
        control,
        register,
        handleSubmit,
        formState,
        setFocus,
        getValues,
        getFieldState,
        setValue,
        trigger,
    } = useForm<ParameterDraft>({
        defaultValues: initialParameterDraft(entry, catalog),
        shouldFocusError: false,
    })
    const parameterNames = useMemo(
        () => catalog.filter((item) => parameterRuntimeId(item) !== undefined).map(parameterName),
        [catalog],
    )
    const averagingCenterError = formState.errors.gearFrequency?.message

    function setAveragingEnabled(enabled: boolean) {
        setValue('averageWide', enabled, {shouldTouch: true, shouldDirty: true})
        const hasCenter = getValues('gearFrequency').trim()
        if (averagingCenterError || (enabled && hasCenter)) void trigger('gearFrequency')
    }

    function registerFormula<Key extends ParameterFormulaField>(key: Key) {
        return register(key, {
            validate(value, draft) {
                const activeCenter = key === 'gearFrequency' && draft.averageWide
                if (activeCenter && !value.trim())
                    return 'Введите выражение для центра диапазона определения среднего.'
                if (
                    entry.mode === 'edit' &&
                    value === formState.defaultValues?.[key] &&
                    !(activeCenter && getFieldState('averageWide').isTouched)
                )
                    return true
                return findParameterExpressionError(value, parameterNames)?.message ?? true
            },
        })
    }

    return {
        control,
        register,
        handleSubmit,
        formState,
        setFocus,
        parameterNames,
        registerFormula,
        averagingCenterError,
        setAveragingEnabled,
    }
}
