import {z} from 'zod'

import {r15iResponseSchema, type EtalonUpdateInput} from './etalon-update'

const id = z.number().int().positive().max(2_147_483_647)
const sha = z.string().regex(/^[a-f\d]{64}$/i)
const contractVersion = r15iResponseSchema.shape.contractVersion
export const groupScopeSchema = z.enum(['room', 'enterprise', 'all-enterprises'])
const binding = z.object({roomLevelId: id, enterpriseLevelId: id})
const place = z.object({id, name: z.string()})
const member = z.object({
    unitId: id,
    name: z.string(),
    unitid: z.string(),
    room: place,
    enterprise: place,
})

export const groupTargetsSchema = z.object({
    contractVersion,
    operation: z.literal('select'),
    readOnly: z.literal(true),
    databaseWritePerformed: z.literal(false),
    etalonId: id,
    revision: id,
    scope: groupScopeSchema,
    scopePlacementId: id.nullable(),
    placementLevelBinding: binding,
    templateName: z.string().trim().min(1),
    selectionSha256: sha,
    members: z.array(member),
})

export const groupUpdateResponseSchema = r15iResponseSchema.extend({
    direction: z.literal('etalon-to-unit'),
    scope: groupScopeSchema,
    selectionSha256: sha,
    memberCount: id,
    selectedUnitIds: z.array(id).min(1),
    changedUnitIds: z.array(id),
})

export const groupLevelSchema = place.extend({deleted_at: z.string().nullable().optional()})
export const groupPlacementSchema = groupLevelSchema.extend({
    level: id,
    parent_id: id.nullable(),
})

export type GroupScope = z.infer<typeof groupScopeSchema>
export type GroupTargets = z.infer<typeof groupTargetsSchema>
export type GroupMember = z.infer<typeof member>
export type GroupUpdateResponse = z.infer<typeof groupUpdateResponseSchema>
export type GroupTargetRequest = {
    etalonId: number
    expectedRevision: number
    scope: GroupScope
    scopePlacementId?: number
    placementLevelBinding: z.infer<typeof binding>
}
export type GroupUpdateInput = GroupTargetRequest & {
    direction: 'etalon-to-unit'
    expectedSelectionSha256: string
    mask: number
    optionsByUnit?: EtalonUpdateInput['optionsByUnit']
}
