import {useEffect, type FormEvent} from 'react'
import {useForm} from 'react-hook-form'

import type {FunctionFields, RouteItem, UnitChannel} from '../model/types'
import {applyFields, display, functionFields, unwrap} from '../utils/utils'

const limitKeys = ['warnLimit', 'alarmLimit'] as const

/** Связывает поля формы с черновиком, меняя только затронутое пользователем поле. */
export function useFunctionForm(
    item: RouteItem,
    std500: boolean,
    diagnostic: boolean,
    channels: UnitChannel[],
    onChange: (item: RouteItem) => void,
    setFormDirty: (dirty: boolean) => void,
) {
    const {
        register,
        getValues,
        getFieldState,
        setError,
        clearErrors,
        formState: {errors},
    } = useForm<FunctionFields>({defaultValues: functionFields(item)})
    const body = unwrap(item.measurementConfig)?.body ?? item.measurementConfig
    const channel = channels.find((channel) => channel.no === body.unitChannelNo)
    const editableNumeric = !std500 && ['Signal', 'Spectrum'].includes(display(body.inputKind))
    const showLimits = !diagnostic && !std500 && body.inputKind === 'Scalar'
    useEffect(() => {
        if (showLimits) return () => setFormDirty(false)
    }, [showLimits, setFormDirty])

    function registerLimit(key: (typeof limitKeys)[number]) {
        const {
            name,
            ref,
            onChange: updateValue,
        } = register(key, {
            setValueAs: (value: unknown) => (value == null || value === '' ? null : Number(value)),
        })
        return {
            name,
            ref,
            'aria-invalid': !!errors[key],
            onInput(event: FormEvent<HTMLInputElement>) {
                // При незавершённом числе браузер может вернуть пустое value.
                if (event.currentTarget.validity.badInput) {
                    setError(key, {type: 'number', message: 'Введите число или очистите поле.'})
                } else {
                    clearErrors(key)
                    void updateValue(event)
                    onChange(applyFields(item, {[key]: getValues(key)}))
                }
                setFormDirty(limitKeys.some((key) => getFieldState(key).invalid))
            },
        }
    }
    function change(event: FormEvent<HTMLFormElement>) {
        const key = (event.target as HTMLInputElement).name as keyof FunctionFields
        if (!['upperFreq', 'size', 'avgCount', 'filterFreq', 'comment'].includes(key)) return
        const fields = getValues()
        for (const key of ['upperFreq', 'size', 'avgCount', 'filterFreq'] as const)
            if (typeof fields[key] === 'number' && !Number.isFinite(fields[key])) fields[key] = ''
        onChange(applyFields(item, {[key]: fields[key]}))
    }
    return {register, registerLimit, errors, body, channel, editableNumeric, showLimits, change}
}
