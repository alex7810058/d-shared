export const envelope = 'E'.repeat(64)
export const candidate = 'C'.repeat(64)
export const material = 'A'.repeat(64)
export const selection = {etalonId: 8, expectedRevision: 7, targetUnitId: 13}
const counts = {blocks: 2, shafts: 2, fulcrums: 1, diagnosticStates: 1}
export const cloneIdsByUnit = {'13': {blocks: {source: 'fresh'}}}
const sourceSlots = [
    {slot: 0, originRouteId: 321},
    {slot: 1, originRouteId: null},
    {slot: 2, originRouteId: null},
]
export const workingRouteSlots = sourceSlots.map((slot) => ({
    ...slot,
    workingRouteId: slot.originRouteId ? 501 : null,
    routeTypeId: slot.originRouteId ? 100 : null,
}))
export const preview = {
    contractVersion: 'dies-etalon-r15e3c-p2f-integrated-idok-preview.v1',
    operation: 'preview',
    etalonId: 8,
    revision: 7,
    scope: 'one',
    targetUnitId: 13,
    decision: 'IDOK',
    envelopeSha256: envelope,
    unavailableReason: null,
    cloneIdsByUnit,
    memberCount: 1,
    members: [
        {
            targetUnitId: 13,
            priorLegacyUnitId: 'P13',
            priorUnitName: 'Насос 13',
            candidateLegacyUnitId: 'REF_1',
            candidateUnitName: 'Эталон насоса',
            candidateSha256: candidate,
            candidate: {routeSlots: sourceSlots},
            unverifiedRouteHeaderSlots: [],
            counts,
        },
    ],
    readOnly: true,
    databaseWritePerformed: false,
}
export const receipt = {
    contractVersion: 'dies-etalon-r15e3c-p2i-modern-full-apply.v1',
    operation: 'apply',
    etalonId: 8,
    revision: 7,
    scope: 'one',
    memberCount: 1,
    expectedP2FEnvelopeSha256: envelope,
    changedTargetUnitIds: [13],
    numericUnitIdsModified: false,
    atomicTransaction: true,
    databaseWritePerformed: true,
    modernFullAssignmentApplied: true,
    members: [
        {
            targetUnitId: 13,
            newLegacyUnitId: 'REF_1',
            candidateSha256: candidate,
            materialSha256: material,
            workingRouteSlots,
        },
    ],
}
export const read = {
    contractVersion: receipt.contractVersion,
    operation: 'readback',
    targetUnitId: 13,
    etalonId: 8,
    sourceRevision: 7,
    assignedLegacyUnitId: 'REF_1',
    unitName: 'Эталон насоса',
    candidateSha256: candidate,
    materialSha256: material,
    workingRouteSlots,
    readOnly: true,
    databaseWritePerformed: false,
}
export const archive = [{uid: 13, id: 11, date: '2026-10-02T09:00:00Z'}]
