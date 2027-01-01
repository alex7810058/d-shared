import {z} from 'zod'

export const routePositionRefusals = {
    AGGREGATE_COPY_ROUTE_AMBIGUOUS: 'Для одной позиции найдено несколько маршрутов.',
    AGGREGATE_COPY_ROUTE_TYPE_UNVERIFIED: 'Не удалось определить вид маршрута по справочнику.',
    AGGREGATE_COPY_MULTIPLE_MAIN_ROUTES: 'У агрегата может быть только один основной маршрут.',
}

export const etalonRoutePositions = [
    {slot: 0, label: 'Позиция 0 — Основной'},
    {slot: 1, label: 'Позиция 1 — Специальный'},
    {slot: 2, label: 'Позиция 2 — СКЗ'},
] as const

const slot = z.union([z.literal(0), z.literal(1), z.literal(2)])
const numericId = z.number().int().positive()
const id = z.union([
    numericId,
    z
        .string()
        .regex(/^[1-9]\d*$/)
        .transform(Number)
        .pipe(numericId),
])
const count = z.number().int().nonnegative()
const sha256 = z.string().regex(/^[a-f\d]{64}$/i)
const header = z.object({
    targetDeviceTypeCode: z.number().int().nullable(),
    std3300EditorConfig: z.record(z.string(), z.unknown()).nullable(),
})
const route = z.object({
    id,
    uid: id,
    name: z.string(),
    routeTypeId: id,
    deletedAt: z.string().nullable(),
    hadDeviceSnapshot: z.boolean(),
    hasExternalDeviceBinding: z.boolean(),
    externalDeviceBindingSha256: sha256,
    header,
    routeContentSha256: sha256,
    items: z.array(z.object({id, hadDeviceBinding: z.boolean()})),
})
const etalonMode = z.object({
    slot,
    routeId: id.nullable(),
    routeTypeId: id.nullable(),
    name: z.string(),
    itemCount: count,
    header: header.nullable(),
})
const readback = z.object({
    contractVersion: z.literal('dies-etalon-r15h-three-route-copy.v1'),
    operation: z.literal('readback'),
    id,
    routeSha256: sha256,
    readOnly: z.literal(true),
    databaseWritePerformed: z.literal(false),
})
export const etalonRouteReadbackSchema = z.discriminatedUnion('kind', [
    readback.extend({
        kind: z.literal('unit'),
        routes: z.array(route),
        workingRouteSlots: z
            .array(z.object({slot, workingRouteId: id.nullable()}))
            .length(3)
            .optional(),
    }),
    readback.extend({
        kind: z.literal('etalon'),
        initialized: z.boolean(),
        revision: id,
        modes: z.array(etalonMode).max(3),
        sourceUnitId: id.nullable(),
        unassignedRoutesCount: count,
        unassignedRoutesSha256: sha256,
    }),
])

export const plannedRouteStage = z.object({
    stage: z.literal('Route'),
    wouldChangeCount: count.max(3),
    skipReason: z.literal('CPP_DESTINATION_LEGACY_ID_EMPTY_OR_TEMPORARY').nullable(),
    sourceRoutesSha256: sha256,
    beforeWorkingRoutesSha256: sha256,
    externalDeviceBindingsUntouched: z.literal(true),
    sourceModes: z
        .array(
            z.object({
                slot,
                sourceRouteId: id.nullable(),
                sourceRouteTypeId: id.nullable(),
                sourceItemCount: count,
            }),
        )
        .length(3),
    modeOperations: z
        .array(
            z.object({
                slot,
                sourceRouteId: id.nullable(),
                targetRouteId: id.nullable().optional(),
                routeTypeId: id.nullable(),
                sourceItemCount: count,
                action: z.enum(['no-op', 'archive', 'replace-archive-prior', 'capture', 'empty']),
                resultSha256: sha256.optional(),
            }),
        )
        .max(3),
})

export const createdRouteSchema = z.object({slot, priorRouteId: id.nullable(), newRouteId: id})

type Readback = z.infer<typeof etalonRouteReadbackSchema>
type RouteSlot = z.infer<typeof slot>
export type WorkingRoutesRead = Extract<Readback, {kind: 'unit'}>
export type EtalonRoutesRead = Extract<Readback, {kind: 'etalon'}>
export type WorkingRoute = z.infer<typeof route>
export type RouteStage = z.infer<typeof plannedRouteStage>
export type CreatedRoute = z.infer<typeof createdRouteSchema>
export type RouteSelections = [string, string, string]
export type RouteOptions = ReadonlyArray<
    | {slot: RouteSlot; sourceRouteId: number | null}
    | {
          slot: RouteSlot
          targetRouteId: number | null
          routeTypeId: number | null
          confirmEmptySourceClear: boolean
      }
>
export type ExchangeRouteSelection = {
    working: WorkingRoutesRead
    etalon: EtalonRoutesRead
    slots: RouteOptions
}
