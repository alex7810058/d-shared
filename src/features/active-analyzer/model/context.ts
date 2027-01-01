import {createContext, useContext} from 'react'
import type {Dispatch, SetStateAction} from 'react'

export type ActiveAnalyzer = {
    id: string
    name: string
    model: string
    deviceTypeCode?: number
    modelId?: number
    family?: string | null
    deviceType?: string | null
}

export const ActiveAnalyzerContext = createContext<
    [ActiveAnalyzer | null, Dispatch<SetStateAction<ActiveAnalyzer | null>>] | null
>(null)

/** Возвращает выбор анализатора для текущей рабочей сессии. */
export function useActiveAnalyzer() {
    const context = useContext(ActiveAnalyzerContext)
    if (!context) throw new Error('Нет контекста выбора анализатора')
    return context
}
