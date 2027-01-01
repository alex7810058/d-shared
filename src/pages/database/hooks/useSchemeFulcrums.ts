import {zodResolver} from '@hookform/resolvers/zod'
import {createContext, useEffect, useLayoutEffect, useRef, type MouseEvent} from 'react'
import {useForm} from 'react-hook-form'
import {z} from 'zod'

import type {SchemeDiagnosis} from '@/entities/diagnosis'

import type {AggregateEditorState} from './useAggregateEditor'

export type SchemeDiagnosisEditor = SchemeDiagnosis & {
    overrides: Map<string, number>
    apply: (next: Map<string, number>) => void
}

// Пустая строка и некорректное число сохраняют прежнюю частоту, в том числе при правке нескольких опор.
const frequency = z
    .string()
    .transform((value) => (value === '' ? undefined : Number(value)))
    .pipe(z.number().optional().catch(undefined))
const schema = z.object({values: z.array(frequency)})

/** Частота опоры в Legacy временная. Её черновик не входит в конфигурацию и не уходит на сервер. */
export function useSchemeFulcrums(editor: AggregateEditorState, diagnosis?: SchemeDiagnosisEditor) {
    const points = editor.baseline.fulcrums
    const form = useForm<z.input<typeof schema>, unknown, z.output<typeof schema>>({
        resolver: zodResolver(schema),
        resetOptions: {keepDirtyValues: true},
        values: {
            values: points.map(({id, number}) => {
                const unique =
                    points.filter((p) => Number(p.number) === Number(number)).length === 1
                const archived = unique ? diagnosis?.spinFrequencies?.[Number(number)] : undefined
                return String(diagnosis?.overrides.get(id) ?? archived ?? 0)
            }),
        },
    })
    // Дозагрузка того же диагноза сохраняет ввод. Другой расчёт начинает с архивных частот.
    const key = diagnosis?.diagnosisKey
    const previousKey = useRef(key)
    const {reset} = form
    useLayoutEffect(() => {
        if (previousKey.current === key) return
        previousKey.current = key
        reset(undefined, {keepDirtyValues: false})
    }, [key, reset])
    const index = (id: string) => points.findIndex((p) => p.id === id)
    const fields = diagnosis && {
        control: form.control,
        index,
        show: diagnosis.showFulcrumParameters,
        reset: (id: string) => form.resetField(`values.${index(id)}`),
    }
    // У CFulcrumsPage поле Fo не вызывает OnDataChanged. Применяется вместе с правками опор.
    const commit = form.handleSubmit(({values}) => {
        if (!diagnosis) return
        const next = new Map(diagnosis.overrides)
        for (const [i, point] of points.entries()) {
            if (!form.getFieldState(`values.${i}`).isDirty) continue
            const value = values[i]
            if (value !== undefined) next.set(point.id, value)
        }
        diagnosis.apply(next)
    })
    return {fields, commit}
}

export const SchemeFulcrumContext =
    createContext<ReturnType<typeof useSchemeFulcrums>['fields']>(undefined)

/** До второго нажатия не разворачивает карточку, иначе центрированный диалог уйдёт из-под мыши. */
export function useFulcrumClick(
    edit: (() => void) | undefined,
    parameters: (() => void) | undefined,
) {
    const timer = useRef<number>(undefined)
    useEffect(() => () => window.clearTimeout(timer.current), [])
    return {
        onClick: (event: MouseEvent) => {
            if (!edit) return
            window.clearTimeout(timer.current)
            if (!parameters || !event.detail) edit()
            else if (event.detail === 1) timer.current = window.setTimeout(edit, 400)
        },
        onDoubleClick:
            parameters &&
            (() => {
                window.clearTimeout(timer.current)
                edit?.()
                parameters()
            }),
    }
}
