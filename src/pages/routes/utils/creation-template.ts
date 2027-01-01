import type {Std500RouteKind} from '../model/editor-mutation'
import type {ConfigKind} from '../model/types'

/** Сопоставляет только подтверждённые названия каталога с шаблонами генератора СТД-3300. */
export function creationTemplate(name: string): ConfigKind | null {
    const keys: Record<string, ConfigKind> = {
        основной: 'standard',
        специальный: 'special',
        скз: 'rms',
    }
    const key = name.trim().toLocaleLowerCase('ru-RU')
    return Object.hasOwn(keys, key) ? keys[key]! : null
}

export const standardRouteKinds: Record<ConfigKind, Std500RouteKind> = {
    standard: 'MAIN',
    special: 'SPECIAL',
    rms: 'RMS',
}
