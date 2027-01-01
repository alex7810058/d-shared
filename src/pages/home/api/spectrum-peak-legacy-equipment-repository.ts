import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import type {SpectrumPeakMechanics} from '../utils/spectrum-peak-equipment'

const position = z.number().int().nonnegative()
const point = z.number().int().positive()
const shaftIdentity = {
    blockNumber: position,
    shaftPosition: position,
}
const targetsSchema = z.object({
    ...shaftIdentity,
    pointNo: point,
    objectOffset: position,
    targetEntryNo: position,
    targetNo: position,
    staticVariables: z.record(z.string(), z.number()),
    masterScopePointNos: z.array(point),
    slaveScopePointNos: z.array(point),
})
const spinModelSchema = z.object({
    ...shaftIdentity,
    pointNo: point,
    fulcrumOffset: position,
    shaftOffset: position,
})

type Target = z.infer<typeof targetsSchema>
const targetClass = {fulcrum: 3, shaft: 4, transmission: 5, supplement: 8} as const

function isPositiveInteger(value: number | undefined): value is number {
    return value !== undefined && Number.isSafeInteger(value) && value > 0
}

function orderedTargets(targets: Target[], entryNo: number) {
    const group = targets.filter((target) => target.targetEntryNo === entryNo)
    return new Set(group.map((target) => target.targetNo)).size === group.length
        ? group.sort((left, right) => left.targetNo - right.targetNo)
        : []
}

function supplementBodies(target: Target) {
    const values = target.staticVariables
    if (values.legacySupplementRawTargetNo !== target.targetNo) return undefined
    switch (values.legacySupplementType) {
        case 0:
            return values.Nlk
        case 1:
            return values.Npoles
        case 2:
            return values.Nml
    }
}

function transmissionFactor(target: Target): SpectrumPeakMechanics['transmissions'][number] | null {
    const incoming = target.targetNo === 0
    const scope = incoming ? target.slaveScopePointNos : target.masterScopePointNos
    if (!scope.includes(target.pointNo)) return null
    const values = target.staticVariables
    const kinds = ['gear', 'sleeve', 'belt'] as const
    const kind = kinds.find((_, index) => index === values.legacyTransmissionType)
    if (!kind) return null
    const factor =
        incoming && kind !== 'sleeve'
            ? values.legacyTransmissionSlaveValue
            : values.legacyTransmissionMasterValue
    return isPositiveInteger(factor) ? {kind, factor} : null
}

/** Читает параметры оборудования из той же версии DAT1, из которой API получил F₀. */
export function parseLegacySpectrumPeakEquipment(
    data: unknown,
    uid: number,
    pointNo: number,
    semanticSha256: string,
): SpectrumPeakMechanics | null {
    const identity = {
        uid: z.literal(uid),
        format: z.literal('legacy-dies-concrete-unit-configuration'),
        schemaVersion: z.literal(1),
        semanticSha256: z.literal(semanticSha256),
    }
    const envelope = z.object({...identity, configurationJson: z.string()}).parse(data)
    const snapshot = z
        .object({
            ...identity,
            spinFrequencyModels: z.array(spinModelSchema),
            targetObjects: z.array(targetsSchema),
        })
        .parse(JSON.parse(envelope.configurationJson))

    const [model, duplicateModel] = snapshot.spinFrequencyModels.filter(
        (candidate) => candidate.pointNo === pointNo,
    )
    if (!model || duplicateModel) return null

    // Номер цели в targetObjects — порядковый номер в архиве. Физическую опору
    // связываем с этой целью по смещению объекта в том же снимке DAT1.
    const [fulcrum, duplicateFulcrum] = snapshot.targetObjects.filter(
        (target) =>
            target.targetEntryNo === targetClass.fulcrum &&
            target.objectOffset === model.fulcrumOffset &&
            target.targetNo === 0,
    )
    if (!fulcrum || duplicateFulcrum) return null
    const targets = snapshot.targetObjects.filter((target) => target.pointNo === fulcrum.pointNo)
    if (
        targets.some(
            (target) =>
                target.blockNumber !== model.blockNumber ||
                target.shaftPosition !== model.shaftPosition,
        )
    )
        return null

    const [shaft, duplicateShaft] = targets.filter(
        (target) => target.targetEntryNo === targetClass.shaft && target.targetNo === 0,
    )
    if (shaft?.objectOffset !== model.shaftOffset || duplicateShaft) return null

    return {
        bodyCounts: orderedTargets(targets, targetClass.supplement)
            .map(supplementBodies)
            .filter(isPositiveInteger),
        transmissions: orderedTargets(targets, targetClass.transmission)
            .map(transmissionFactor)
            .filter((transmission) => transmission !== null),
    }
}

/** Получает только подтверждённые параметры прямого спектра архивной опоры. */
export function getLegacySpectrumPeakEquipment(
    uid: number,
    pointNo: number,
    semanticSha256: string,
    isCurrent: () => boolean,
) {
    return diezApi.request(
        {
            iface: apiIfaces.hub,
            method: apiMethods.getDiagnosticConcreteUnitConfiguration,
            data: {uid},
        },
        (data) => parseLegacySpectrumPeakEquipment(data, uid, pointNo, semanticSha256),
        {isCurrent},
    )
}
