import {useLayoutEffect} from 'react'

import {useApplicationSettings} from '@/entities/application-settings'

/** Обновляет фон рабочих окон и диалогов в порталах только на время сеанса оператора. */
export function useWorkspaceAppearance(userId: number | undefined) {
    const {windowBackground, dialogBackground} = useApplicationSettings(userId, ({appearance}) => ({
        windowBackground: appearance?.windowBackground,
        dialogBackground: appearance?.dialogBackground,
    }))
    useLayoutEffect(() => {
        if (!windowBackground || !dialogBackground) return
        const {style} = document.body
        style.setProperty('--workspace-window', windowBackground)
        style.setProperty('--workspace-dialog', dialogBackground)
        return () => {
            style.removeProperty('--workspace-window')
            style.removeProperty('--workspace-dialog')
        }
    }, [windowBackground, dialogBackground])
}
