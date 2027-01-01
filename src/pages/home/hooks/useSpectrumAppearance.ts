import {useApplicationSettings} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'

import {getSpectrumLabelStyles} from '../utils/acoustic-axis-style'

/** Читает оформление текущего оператора без изменения исходной темы при пустом профиле. */
export function useSpectrumAppearance() {
    const userId = useSessionStore((state) => state.user?.id)
    return useApplicationSettings(userId, (profile) => profile.appearance)
}

/** Возвращает стили меток текущего оператора. */
export function useSpectrumLabelStyles() {
    return getSpectrumLabelStyles(useSpectrumAppearance())
}
