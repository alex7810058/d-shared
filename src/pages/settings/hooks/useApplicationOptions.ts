import {zodResolver} from '@hookform/resolvers/zod'
import {useQuery} from '@tanstack/react-query'
import {useEffect, useMemo, useState} from 'react'
import {useForm, type FieldErrors, type FieldPath} from 'react-hook-form'
import {toast} from 'sonner'

import {useInstallVibration} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {getPrognosisSettings} from '../api/prognosis'
import {
    applyOptions,
    optionsForProfile,
    readOptions,
    storageWarning,
    type ApplicationOptions,
    type OptionsInput,
} from '../model/application-options'

/** Загружает только профиль прогноза. Остальные вкладки доступны с момента открытия. */
export function useApplicationOptions(userId: number, sessionId: symbol) {
    const install = useInstallVibration(sessionId)
    const [tab, setTab] = useState('general')
    const [local, setLocal] = useState(() => readOptions(userId, install))
    const {data, status} = useQuery({
        queryKey: queryKeys.prognosisSettings,
        queryFn: getPrognosisSettings,
        gcTime: 0,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
    })
    const initial = useMemo(
        () =>
            data
                ? {...local, prognosis: readOptions(userId, local.installVibration, data).prognosis}
                : local,
        [data, local, userId],
    )
    const form = useForm<OptionsInput, unknown, ApplicationOptions>({
        defaultValues: initial,
        resolver: zodResolver(optionsForProfile(initial)),
        shouldFocusError: false,
    })
    const {setValue, setFocus} = form
    const [focusRequest, requestFocus] = useState<{name: FieldPath<OptionsInput>}>()
    // Новая вкладка регистрирует поля при отрисовке после проверки формы.
    useEffect(() => {
        if (focusRequest) setFocus(focusRequest.name)
    }, [focusRequest, setFocus])
    useEffect(() => {
        if (data) setValue('prognosis', initial.prognosis)
    }, [data, initial.prognosis, setValue])

    // И после сохранения, и после отмены перечитываем фактический профиль.
    // Сброс вида мог изменить его прямо во время редактирования других вкладок.
    function restore(enabled: boolean) {
        const saved = readOptions(userId, enabled, data)
        setLocal(saved)
        form.reset(saved)
    }

    function invalid(errors: FieldErrors<OptionsInput>) {
        const configuration = !!errors.prognosis
        setTab(configuration ? 'configuration' : 'appearance')
        toast.warning(
            configuration
                ? 'Проверьте границы прогноза. Глубину истории и интервал укажите в целых днях.'
                : errors.appearance?.fontFamily
                  ? 'Укажите гарнитуру шрифта меток.'
                  : errors.appearance?.fontSize
                    ? 'Укажите размер шрифта больше нуля.'
                    : errors.forecastDays
                      ? 'Укажите интервал прогноза тренда в целых днях, не более 4 999.'
                      : 'Проверьте значения порогов работ.',
        )
        const field = (['minPrb', 'maxStrength', 'maxDepth', 'maxInterval'] as const).find(
            (key) => errors.prognosis?.[key],
        )
        if (field) requestFocus({name: `prognosis.${field}` as const})
        else if (errors.appearance?.fontFamily) requestFocus({name: 'appearance.fontFamily'})
        else if (errors.appearance?.fontSize) requestFocus({name: 'appearance.fontSize'})
        else if (errors.forecastDays) requestFocus({name: 'forecastDays'})
        else
            requestFocus({
                name: errors.repairJobs?.minPrb ? 'repairJobs.minPrb' : 'repairJobs.minStrength',
            })
    }

    const submit = form.handleSubmit((next) => {
        if (useSessionStore.getState().sessionId !== sessionId) return
        const saved = applyOptions(userId, sessionId, initial, next)
        restore(next.installVibration)
        if (saved) toast.success('Настройки сохранены')
        else toast.warning(storageWarning)
    }, invalid)
    return {form, tab, setTab, status, submit, cancel: () => restore(install)}
}
