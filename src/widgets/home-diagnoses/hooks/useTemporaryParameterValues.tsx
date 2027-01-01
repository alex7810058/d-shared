import {createContext, useContext, useState, type ReactNode} from 'react'

import {useSessionStore} from '@/entities/session'

type Props = {
    uid: number
    runId?: number
    date?: string
    calculationRevision?: number
    children: ReactNode
}
type TemporaryValues = {
    revision: number
    values: ReadonlyMap<string, number>
    change: (address: string, value: number) => void
}

const TemporaryValuesContext = createContext<TemporaryValues | null>(null)

/** Все окна одного диагноза видят одну правку. При смене расчёта или сеанса она исчезает. */
export function TemporaryParameterValues({uid, runId, date, calculationRevision, children}: Props) {
    const sessionId = useSessionStore((state) => state.sessionId)
    const scope = JSON.stringify([uid, runId, date, calculationRevision])
    const [current, setCurrent] = useState(() => ({
        scope,
        sessionId,
        revision: 0,
        values: new Map<string, number>(),
    }))
    // Сброс до отрисовки строк исключает перенос даже незавершённого ввода на другую дату.
    if (scope !== current.scope || sessionId !== current.sessionId) {
        setCurrent({scope, sessionId, revision: current.revision + 1, values: new Map()})
    }
    const change = (address: string, value: number) => {
        if (sessionId !== useSessionStore.getState().sessionId) return
        setCurrent((state) =>
            state.revision === current.revision
                ? {...state, values: new Map(state.values).set(address, value)}
                : state,
        )
    }
    return (
        <TemporaryValuesContext.Provider value={date ? {...current, change} : null}>
            {children}
        </TemporaryValuesContext.Provider>
    )
}

/** Возвращает изменения для таблиц открытого диагноза без записи в архив и кэш запросов. */
export function useTemporaryParameterValues() {
    return useContext(TemporaryValuesContext)
}
