import type {SchemeKind} from '@/entities/aggregate'
import type {Diagnosis} from '@/entities/diagnosis'

import type {AggregateDraft} from '../api/aggregate-draft-api'

export const schemeModes = [
    {id: 'shaft', label: 'Вал', color: 'bg-emerald-500'},
    {id: 'fulcrum', label: 'Опора', color: 'bg-amber-500'},
    {id: 'transmission', label: 'Передача', color: 'bg-violet-500'},
    {id: 'supplement', label: 'Довесок', color: 'bg-pink-500'},
    {id: 'text', label: 'Текст', color: 'bg-gray-500'},
] as const

export type SchemeMode = (typeof schemeModes)[number]['id']
export type {SchemeKind, SchemeRect} from '@/entities/aggregate'
export type PendingSchemeImage = {url: string; width: number; height: number; mime: string}
export type AggregateSchemesProps = {
    unit: AggregateDraft
    revision?: number
    standardNodeId?: string
    vibrations?: Diagnosis['vibrations']
    onChange?: (unit: AggregateDraft) => void
    images?: Record<SchemeKind, string>
    imageStatus?: 'loading' | 'ready' | 'error'
    onImageChange?: (kind: SchemeKind, value: string) => void
    onImagePendingChange?: (pending: boolean) => void
}
