import {useFormContext} from 'react-hook-form'
import {toast} from 'sonner'

import {useSessionStore} from '@/entities/session'

import {
    resetView,
    storageWarning,
    type ApplicationOptions,
    type OptionsInput,
} from '../model/application-options'

/** Сброс «Вида» сразу меняет профиль и обновляет только поля этой вкладки. */
export function useAppearanceReset() {
    const userId = useSessionStore((state) => state.user?.id)
    const {setValue, clearErrors} = useFormContext<OptionsInput, unknown, ApplicationOptions>()
    return () => {
        if (userId === undefined) return
        const {appearance, showSmoothed, showForecast, forecastDays, repairJobs, saved} =
            resetView(userId)
        if (!saved) toast.warning(storageWarning)
        setValue('appearance', appearance, {shouldDirty: true})
        setValue('showSmoothed', showSmoothed, {shouldDirty: true})
        setValue('showForecast', showForecast, {shouldDirty: true})
        setValue('forecastDays', forecastDays, {shouldDirty: true})
        setValue('repairJobs', repairJobs, {shouldDirty: true})
        clearErrors(['appearance', 'showSmoothed', 'showForecast', 'forecastDays', 'repairJobs'])
    }
}
