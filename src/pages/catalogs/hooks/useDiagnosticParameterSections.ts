import {useLayoutEffect, useState} from 'react'
import type {FieldErrors, UseFormSetFocus} from 'react-hook-form'

import {findParameterExpressionError} from '@/entities/catalog'

import type {ParameterDraft} from '../model/diagnostic-parameter-draft'
import {
    parameterFormulaField,
    parameterSections,
    type ParameterSectionKey,
} from '../model/diagnostic-parameter-fields'

/** Управляет секциями редактора и переводит фокус к первой ошибке формулы после раскрытия. */
export function useDiagnosticParameterSections(
    draft: Parameters<typeof parameterSections>[0],
    parameterNames: readonly string[],
    setFocus: UseFormSetFocus<ParameterDraft>,
) {
    const sections = parameterSections(draft)
    const [sectionStates, setSectionStates] = useState<
        Partial<Record<ParameterSectionKey, boolean>>
    >({})
    const [focusRequest, setFocusRequest] = useState<{
        input: HTMLInputElement | HTMLTextAreaElement | null
        range?: {start: number; end: number}
    } | null>(null)

    useLayoutEffect(() => {
        if (!focusRequest) return
        const {input, range} = focusRequest
        if (!input) {
            setFocus('averageWide')
            return
        }

        input.focus()
        if (range) input.setSelectionRange(range.start, range.end)
    }, [focusRequest, setFocus])

    function isSectionOpen(key: ParameterSectionKey) {
        return sectionStates[key] ?? true
    }

    function setSectionOpen(key: ParameterSectionKey, open: boolean) {
        setSectionStates((states) => ({...states, [key]: open}))
    }

    function focusFormulaError(errors: FieldErrors<ParameterDraft>) {
        for (const section of sections) {
            for (const field of section.fields) {
                const key = parameterFormulaField(field.key)
                if (!key) continue
                const input = errors[key]?.ref
                if (!(input instanceof HTMLInputElement || input instanceof HTMLTextAreaElement))
                    continue

                setSectionOpen(section.key, true)
                setFocusRequest(
                    key === 'gearFrequency' && input.disabled
                        ? {input: null}
                        : {input, range: findParameterExpressionError(input.value, parameterNames)},
                )
                return
            }
        }
    }

    return {sections, isSectionOpen, setSectionOpen, focusFormulaError}
}
