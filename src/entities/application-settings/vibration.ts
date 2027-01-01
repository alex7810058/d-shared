import {create} from 'zustand'

// В Winads переключатель отсутствует в INI. Обновление токена сохраняет идентификатор сеанса.
const useVibration = create<{sessionId: symbol | null}>(() => ({sessionId: null}))

/** Включает установку недостающих правил только до выхода из текущего сеанса. */
export function setInstallVibration(sessionId: symbol | null, enabled: boolean) {
    useVibration.setState({sessionId: enabled ? sessionId : null})
}

/** Читает флажок для текущего сеанса, в том числе после повторного входа того же оператора. */
export function useInstallVibration(sessionId: symbol | null) {
    return useVibration((state) => sessionId !== null && sessionId === state.sessionId)
}
