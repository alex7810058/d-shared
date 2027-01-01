import {z} from 'zod'

import {createdRouteSchema, plannedRouteStage, type RouteOptions} from './etalon-update-routes'

export const etalonUpdateCategories = [
    {bit: 1, label: 'Рисунки'},
    {bit: 2, label: 'Диагностические состояния'},
    {bit: 4, label: 'Конфигурация'},
    {bit: 8, label: 'Маршруты'},
] as const

const direction = z.enum(['etalon-to-unit', 'unit-to-etalon'])

const uid = z.number().int().positive().max(2_147_483_647)
const count = z.number().int().nonnegative()
const sha256 = z.string().regex(/^[a-f\d]{64}$/i)
const row = z.looseObject({id: z.string().min(1)})
const rows = z.array(row)
const configuration = z.object({
    blocks: rows,
    shafts: rows,
    fulcrums: rows,
    transmissions: rows,
    bearings: rows,
    supplements: rows,
})

export const r13EtalonSchema = z.object({
    name: z.string().trim().min(1),
    etalonId: uid,
    revision: uid,
    databaseWritePerformed: z.literal(false),
    contractVersion: z.literal(1),
    archived: z.literal(false),
    snapshot: z.object({
        version: z.literal(1),
        configuration,
        properties: z.object({
            templateName: z.string().nullable().optional(),
            masterShaftNo: z.number().int().nullable().optional(),
            maxInspectIntervalDays: z.number().int().nonnegative().optional().catch(undefined),
            monitoring: z.boolean().optional().catch(undefined),
            reportId: z.number().int().min(-1).optional().catch(undefined),
        }),
        diesLegacyTemplateIdentityV1: z.unknown().optional(),
        diesEditableDiagnosticStatesV1: z.unknown().optional(),
        diesIdokBlockSchemesP2CV1: z.unknown().optional(),
    }),
})

const stageName = z.enum(['Route', 'CfgDs', 'Picture'])
const stage = z.object({
    unitId: uid,
    stage: stageName,
    previewSha256: sha256,
    changedCount: count,
    beforeRevision: uid.optional(),
    afterRevision: uid.optional(),
})
const projected = z.object({
    unitId: uid,
    matchedBlocks: count,
    cancelled: z.boolean(),
    changed: z.boolean(),
    afterConfigSha256: sha256,
})
const cfgDs = projected.extend({
    changedCfg: z.boolean(),
    changedMeta: z.boolean().optional(),
    changedDs: z.boolean(),
    afterDsSha256: sha256,
    afterTopMetaSha256: sha256,
    afterMasterShaftNo: z.number().int().nullable().optional(),
    afterDiagnosticStates: z.object({contractVersion: z.literal(1), items: z.array(z.unknown())}),
    nestedFourSetClonedBlocks: z.array(z.string()),
})
const picture = projected.extend({
    changedPicture: z.boolean(),
    changedBounds: z.boolean(),
    afterPictureSha256: sha256,
})
const projectedStage = stage.extend({
    wouldChangeCount: count,
    omittedReferences: z.array(z.union([z.string(), z.looseObject({sourceFulcrumId: z.string()})])),
    unverifiedProcessorBindings: z
        .array(z.looseObject({diagnosticStateId: z.string(), processorName: z.string()}))
        .optional(),
})

export const r15iResponseSchema = z.object({
    contractVersion: z.literal('dies-etalon-r15i-atomic-masked-update.v1'),
    operation: z.enum(['preview', 'apply']),
    direction,
    preservesEtalonTemplateName: z.boolean().optional(),
    scope: z.literal('one'),
    mask: z.number().int().min(1).max(15),
    stages: z.array(stageName),
    etalonId: uid,
    revision: uid,
    finalRevision: uid,
    memberCount: z.literal(1),
    selectedUnitIds: z.tuple([uid]),
    preliminary: z.array(
        z.discriminatedUnion('stage', [
            stage.extend(plannedRouteStage.shape),
            projectedStage.extend({stage: z.literal('CfgDs'), memberReports: z.tuple([cfgDs])}),
            projectedStage.extend({stage: z.literal('Picture'), memberReports: z.tuple([picture])}),
        ]),
    ),
    performed: z.array(stage.extend({createdRoutes: z.array(createdRouteSchema).optional()})),
    changedUnitIds: z.array(uid).max(1),
    changedCount: count,
    previewSha256: sha256,
    databaseWritePerformed: z.boolean(),
    readOnly: z.boolean(),
    atomicTransaction: z.boolean(),
    independentReadbackRequired: z.literal(true),
})

const commonRead = z.object({
    operation: z.literal('readback'),
    id: uid,
    configurationSha256: sha256,
    readOnly: z.literal(true),
})
const configurationRead = commonRead.extend({
    contractVersion: z.literal('dies-etalon-r15f-source-exact-cfg-ds.v1'),
    configuration,
    topMetaSha256: sha256,
    diagnosticStatesInitialized: z.boolean(),
    dsSha256: sha256,
    dsCount: count.nullable(),
})
const picturesRead = commonRead.extend({
    contractVersion: z.literal('dies-etalon-r15fg-ds-picture.v1'),
    picturesInitialized: z.boolean(),
    pictureSha256: sha256,
    schemeCount: count.nullable(),
})
const etalonRead = {kind: z.literal('etalon'), revision: uid, identity: z.null()}
const unitRead = {
    kind: z.literal('unit'),
    revision: z.null().optional(),
    identity: z.object({id: uid, unitid: z.string(), name: z.string()}),
}
export const r15fReadSchema = z.discriminatedUnion('kind', [
    configurationRead.extend(unitRead),
    configurationRead.extend(etalonRead),
])
export const r15fgReadSchema = z.discriminatedUnion('kind', [
    picturesRead.extend({
        ...unitRead,
        identity: z.object({uid, unitid: z.string(), name: z.string()}),
    }),
    picturesRead.extend(etalonRead),
])

export type Etalon = z.infer<typeof r13EtalonSchema>
export type EtalonConfiguration = z.infer<typeof configuration>
export type EtalonUpdateResponse = z.infer<typeof r15iResponseSchema>
export type EtalonUpdateRead = z.infer<typeof r15fReadSchema>
export type EtalonPictureRead = z.infer<typeof r15fgReadSchema>
export type EtalonUpdateDirection = z.infer<typeof direction>
export type EtalonBlockDecision = 'IDYES' | 'IDCANCEL'
export type NestedEtalonChoices = Record<string, 'IDYES' | 'IDNO'>
export type EtalonUpdateInput = {
    etalonId: number
    expectedRevision: number
    mask: number
    scope: 'one'
    optionsByUnit?: Record<
        string,
        {
            cfgDs?: {blockDecision?: EtalonBlockDecision; nestedDecisions: NestedEtalonChoices}
            picture?: {blockDecision?: EtalonBlockDecision; nestedDecisions: NestedEtalonChoices}
            route?: {slots: RouteOptions}
        }
    >
} & (
    | {direction: 'etalon-to-unit'; targetUnitId: number}
    | {direction: 'unit-to-etalon'; sourceUnitId: number}
)
