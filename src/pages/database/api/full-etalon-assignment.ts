import {z} from 'zod'

import {diagnosisRepository} from '@/entities/diagnosis'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {fullEtalonAssignmentUnavailable} from '../utils/full-etalon-assignment'

type Selection = {etalonId: number; expectedRevision: number; targetUnitId: number}

const id = z.number().int().positive()
const text = z.string().min(1)
const digest = z
    .string()
    .regex(/^[a-f\d]{64}$/i)
    .transform((value) => value.toUpperCase())
const count = z.number().int().nonnegative()
const p2iVersion = 'dies-etalon-r15e3c-p2i-modern-full-apply.v1'
const counts = z.object({blocks: count, shafts: count, fulcrums: count, diagnosticStates: count})
const replacementSummary = z.object({
    previousCount: count,
    nextCount: count,
    previousSha256: digest,
    nextSha256: digest,
})
const assignmentChanges = {
    replacedMainRouteId: id.nullable().optional(),
    archivedRouteIds: z
        .array(id)
        .refine((ids) => ids.length === new Set(ids).size)
        .optional(),
    possibleDefectChanges: replacementSummary.optional(),
    blockSchemeChanges: replacementSummary.optional(),
}
const slot = z.object({slot: z.number().int().min(0).max(2), originRouteId: id.nullable()})
const workingSlot = slot.extend({
    workingRouteId: id.nullable(),
    routeTypeId: id.nullable(),
})

const previewSchema = z.object({
    contractVersion: z.literal('dies-etalon-r15e3c-p2f-integrated-idok-preview.v1'),
    operation: z.literal('preview'),
    etalonId: id,
    revision: id,
    scope: z.literal('one'),
    targetUnitId: id,
    decision: z.literal('IDOK'),
    envelopeSha256: digest,
    unavailableReason: text.nullable(),
    cloneIdsByUnit: z.record(z.string(), z.record(z.string(), z.record(z.string(), text))),
    memberCount: z.literal(1),
    members: z.tuple([
        z.object({
            targetUnitId: id,
            priorLegacyUnitId: text,
            priorUnitName: text,
            candidateLegacyUnitId: text,
            candidateUnitName: text,
            candidateSha256: digest,
            candidate: z.object({routeSlots: z.array(slot).length(3)}),
            unverifiedRouteHeaderSlots: z.array(slot.shape.slot),
            counts,
            ...assignmentChanges,
        }),
    ]),
    readOnly: z.literal(true),
    databaseWritePerformed: z.literal(false),
})
const receiptSchema = z.object({
    contractVersion: z.literal(p2iVersion),
    operation: z.literal('apply'),
    etalonId: id,
    revision: id,
    scope: z.literal('one'),
    memberCount: z.literal(1),
    expectedP2FEnvelopeSha256: digest,
    changedTargetUnitIds: z.tuple([id]),
    numericUnitIdsModified: z.literal(false),
    atomicTransaction: z.literal(true),
    databaseWritePerformed: z.literal(true),
    modernFullAssignmentApplied: z.literal(true),
    members: z.tuple([
        z.object({
            targetUnitId: id,
            newLegacyUnitId: text,
            candidateSha256: digest,
            materialSha256: digest,
            workingRouteSlots: z.array(workingSlot).length(3),
            ...assignmentChanges,
        }),
    ]),
})
const readSchema = z.object({
    contractVersion: z.literal(p2iVersion),
    operation: z.literal('readback'),
    targetUnitId: id,
    etalonId: id,
    sourceRevision: id,
    assignedLegacyUnitId: text,
    unitName: text,
    candidateSha256: digest,
    materialSha256: digest,
    workingRouteSlots: z.array(workingSlot).length(3),
    ...assignmentChanges,
    readOnly: z.literal(true),
    databaseWritePerformed: z.literal(false),
})

export type FullEtalonAssignmentPlan = Omit<z.infer<typeof previewSchema>, 'members'> & {
    member: z.infer<typeof previewSchema>['members'][0]
    archivedRuns: {id: number; date: string}[]
}
export type FullEtalonAssignmentReceipt = z.infer<typeof receiptSchema>

function replacementMatches(
    expected: z.infer<typeof replacementSummary> | undefined,
    actual: z.infer<typeof replacementSummary> | undefined,
) {
    return (
        expected?.previousCount === actual?.previousCount &&
        expected?.nextCount === actual?.nextCount &&
        expected?.previousSha256 === actual?.previousSha256 &&
        expected?.nextSha256 === actual?.nextSha256
    )
}

function workingRoutesMatch(
    plan: FullEtalonAssignmentPlan['member'],
    result: Pick<
        FullEtalonAssignmentReceipt['members'][0],
        'archivedRouteIds' | 'replacedMainRouteId' | 'workingRouteSlots'
    >,
): boolean {
    const {archivedRouteIds, replacedMainRouteId, workingRouteSlots: copies} = result
    if (
        replacedMainRouteId !== plan.replacedMainRouteId ||
        archivedRouteIds?.length !== plan.archivedRouteIds?.length ||
        archivedRouteIds?.some((id) => !plan.archivedRouteIds?.includes(id))
    )
        return false
    const slots = plan.candidate.routeSlots
    const ids = copies.flatMap((item) =>
        item.workingRouteId === null ? [] : [item.workingRouteId],
    )
    const sources = new Set(slots.map((item) => item.originRouteId))
    return (
        ids.length === new Set(ids).size &&
        ids.every((id) => id !== replacedMainRouteId && !archivedRouteIds?.includes(id)) &&
        slots.every((item, index) => {
            const copy = copies[index]
            return (
                copy?.slot === item.slot &&
                copy.originRouteId === item.originRouteId &&
                (item.originRouteId === null
                    ? copy.workingRouteId === null && copy.routeTypeId === null
                    : copy.workingRouteId !== null &&
                      copy.routeTypeId !== null &&
                      !sources.has(copy.workingRouteId))
            )
        })
    )
}

/** Готовит полную замену и сверяет запись, маршруты и доступность прежних диагнозов. */
export const fullEtalonAssignmentApi = {
    preview: async (selection: Selection): Promise<FullEtalonAssignmentPlan> => {
        const {members, ...result} = await diezApi.request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.previewIntegratedIdokP2F,
                data: {...selection, scope: 'one', decision: 'IDOK'},
            },
            (value) => previewSchema.parse(value),
        )
        const [member] = members
        if (
            result.etalonId !== selection.etalonId ||
            result.revision !== selection.expectedRevision ||
            result.targetUnitId !== selection.targetUnitId ||
            member.targetUnitId !== selection.targetUnitId ||
            (member.replacedMainRouteId != null &&
                member.archivedRouteIds !== undefined &&
                !member.archivedRouteIds.includes(member.replacedMainRouteId)) ||
            Object.keys(result.cloneIdsByUnit).join() !== String(selection.targetUnitId) ||
            member.candidate.routeSlots.some((item, index) => item.slot !== index) ||
            member.unverifiedRouteHeaderSlots.some(
                (slot) => member.candidate.routeSlots[slot]?.originRouteId === null,
            )
        )
            throw Error('Предпросмотр полного присваивания не соответствует выбранной паре.')
        const unavailableReason =
            result.unavailableReason === null
                ? null
                : fullEtalonAssignmentUnavailable(result.unavailableReason)
        const archivedRuns =
            unavailableReason === null
                ? await diagnosisRepository.getHistory(selection.targetUnitId)
                : []
        return {...result, member, archivedRuns, unavailableReason}
    },
    apply: async (plan: FullEtalonAssignmentPlan): Promise<FullEtalonAssignmentReceipt> => {
        if (plan.unavailableReason !== null) throw Error(plan.unavailableReason)
        return diezApi.request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.applyModernFullIdokP2I,
                data: {
                    etalonId: plan.etalonId,
                    expectedRevision: plan.revision,
                    scope: 'one',
                    targetUnitId: plan.targetUnitId,
                    confirm: 'apply-modern-full-idok',
                    cloneIdsByUnit: plan.cloneIdsByUnit,
                    expectedP2FEnvelopeSha256: plan.envelopeSha256,
                },
            },
            (value) => {
                const result = receiptSchema.parse(value)
                const [member] = result.members
                if (
                    result.etalonId !== plan.etalonId ||
                    result.revision !== plan.revision ||
                    result.expectedP2FEnvelopeSha256 !== plan.envelopeSha256 ||
                    result.changedTargetUnitIds[0] !== plan.targetUnitId ||
                    member.targetUnitId !== plan.targetUnitId ||
                    member.newLegacyUnitId !== plan.member.candidateLegacyUnitId ||
                    member.candidateSha256 !== plan.member.candidateSha256 ||
                    !replacementMatches(
                        plan.member.possibleDefectChanges,
                        member.possibleDefectChanges,
                    ) ||
                    !replacementMatches(
                        plan.member.blockSchemeChanges,
                        member.blockSchemeChanges,
                    ) ||
                    !workingRoutesMatch(plan.member, member)
                )
                    throw Error('Ответ о записи не соответствует плану полного присваивания.')
                return result
            },
        )
    },
    verify: async (plan: FullEtalonAssignmentPlan, receipt?: FullEtalonAssignmentReceipt) => {
        const uid = plan.targetUnitId
        const [result, history] = await Promise.all([
            diezApi.request(
                {iface: apiIfaces.unit, method: apiMethods.readModernFullIdokP2I, data: {uid}},
                (value) => readSchema.parse(value),
            ),
            diagnosisRepository.getHistory(uid),
        ])
        const confirmed = receipt?.members[0]
        const historyById = new Map(history.map((run) => [run.id, Date.parse(run.date)]))
        return (
            result.targetUnitId === uid &&
            result.etalonId === plan.etalonId &&
            result.sourceRevision === plan.revision &&
            result.assignedLegacyUnitId === plan.member.candidateLegacyUnitId &&
            result.unitName === plan.member.candidateUnitName &&
            result.candidateSha256 === plan.member.candidateSha256 &&
            replacementMatches(plan.member.possibleDefectChanges, result.possibleDefectChanges) &&
            replacementMatches(plan.member.blockSchemeChanges, result.blockSchemeChanges) &&
            workingRoutesMatch(plan.member, result) &&
            (!confirmed ||
                (result.materialSha256 === confirmed.materialSha256 &&
                    result.workingRouteSlots.every(
                        (slot, index) =>
                            slot.workingRouteId ===
                                confirmed.workingRouteSlots[index]?.workingRouteId &&
                            slot.routeTypeId === confirmed.workingRouteSlots[index]?.routeTypeId,
                    ))) &&
            plan.archivedRuns.every((run) => historyById.get(run.id) === Date.parse(run.date))
        )
    },
}
