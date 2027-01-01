import {useEffect, useState} from 'react'
import type {ReactNode} from 'react'
import {z} from 'zod'

import {ActiveAnalyzerContext, type ActiveAnalyzer} from '../model/context'

const analyzerSchema = z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    model: z.string().min(1),
    deviceTypeCode: z.number().optional(),
    modelId: z.number().optional(),
    family: z.string().nullable().optional(),
    deviceType: z.string().nullable().optional(),
})

function readSelection(userId: number | undefined): ActiveAnalyzer | null {
    if (userId === undefined) return null
    try {
        const result = analyzerSchema.safeParse(
            JSON.parse(localStorage.getItem(`diez.workspace.${userId}.analyzer`) ?? 'null'),
        )
        return result.success ? result.data : null
    } catch {
        return null
    }
}

export function ActiveAnalyzerProvider({children, userId}: {children: ReactNode; userId?: number}) {
    const selection = useState<ActiveAnalyzer | null>(() => readSelection(userId))
    const analyzer = selection[0]
    useEffect(() => {
        if (userId === undefined) return
        try {
            const key = `diez.workspace.${userId}.analyzer`
            if (analyzer === null) localStorage.removeItem(key)
            else localStorage.setItem(key, JSON.stringify(analyzer))
        } catch {
            // Выбор остаётся доступным в текущей сессии.
        }
    }, [userId, analyzer])
    return (
        <ActiveAnalyzerContext.Provider value={selection}>
            {children}
        </ActiveAnalyzerContext.Provider>
    )
}
