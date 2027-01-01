import type {LegacyCreationContext} from '../model/legacy-creation'
import type {EditorCapabilities, MeasureRoute} from '../model/types'
import {standardRouteKinds} from './creation-template'
import {unwrap} from './utils'

// RouteStd500.cpp задаёт огибающую для отдельных направлений каждого вида.
const roundedDirections = {
    MAIN: ['Vert', 'Horz'],
    SPECIAL: ['Vert', 'Horz', 'Axial'],
    RMS: [],
} as const

/** Находит единственный профиль выбранного вида с подтверждёнными направлениями огибающей. */
export function creationProfile(
    context: LegacyCreationContext | null,
    capabilities: EditorCapabilities | undefined,
) {
    if (context?.family !== 'STD500' || !capabilities?.std500 || !capabilities.mutationSupported)
        return
    const kind = standardRouteKinds[context.template]
    const matches = capabilities.routeKinds?.filter(
        (row) => row.routeTypeId === context.routeTypeId && row.kind === kind,
    )
    if (matches?.length !== 1) return
    const profile = matches[0]!
    const rounded = roundedDirections[kind]
    if (
        profile.roundedDirections.length === rounded.length &&
        rounded.every((direction) => profile.roundedDirections.includes(direction))
    )
        return profile
}

export const unsupportedCreationProfile = 'Создание стандартного маршрута СТД-500 пока недоступно.'

/** Проверяет поддержку конкретного вида стандарта, не подменяя вид первым доступным. */
export function creationCapabilitiesReason(
    context: LegacyCreationContext | null,
    capabilities: EditorCapabilities | undefined,
) {
    return context?.family === 'STD500' && !creationProfile(context, capabilities)
        ? unsupportedCreationProfile
        : ''
}

/** Сверяет состав генератора с реальными опорами и режимами подтверждённого профиля. */
export function verifyCreationPreview(
    preview: MeasureRoute,
    context: LegacyCreationContext,
    profile: NonNullable<ReturnType<typeof creationProfile>>,
) {
    const slots = new Set<string>()
    for (const {fulcrumNo, direction} of context.groups) {
        slots.add(JSON.stringify([fulcrumNo, direction, 'Ordinary']))
        if (profile.roundedDirections.includes(direction))
            slots.add(JSON.stringify([fulcrumNo, direction, 'Rounded']))
    }
    const message = 'Состав стандартного маршрута не соответствует опорам и выбранному виду.'
    if (!slots.size || preview.items.length !== slots.size) throw new Error(message)
    for (const item of preview.items) {
        const body = unwrap(item.measurementConfig)?.body
        if (
            body?.deviceType !== 'STD500' ||
            !slots.delete(JSON.stringify([body.fulcrumNo, body.direction, body.mode]))
        )
            throw new Error(message)
    }
}
