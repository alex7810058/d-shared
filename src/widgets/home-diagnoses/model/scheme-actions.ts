import {createContext, type ReactNode, type RefObject} from 'react'

import type {SchemeAnnotation} from '@/entities/aggregate'
import type {SchemeObject, SchemeDiagnosis} from '@/entities/diagnosis'

export type SchemeTransition = {proceed: () => void; cancel?: () => void}
export type SchemeLeave = RefObject<((next: SchemeTransition) => void) | null>

export const SchemeActionsContext = createContext<{
    showProperties: (target: SchemeObject) => void
    renderProperties?: (context: SchemeDiagnosis) => ReactNode
    saveAnnotation: (change: SchemeAnnotation | readonly SchemeAnnotation[]) => Promise<boolean>
    beforeLeave?: SchemeLeave
    saving: boolean
} | null>(null)
