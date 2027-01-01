import {describe, expect, it} from 'vitest'

import {parseLegacySpectrumPeakEquipment} from './spectrum-peak-legacy-equipment-repository'

const uid = 37
const semanticSha256 = 'A'.repeat(64)
const pointNo = 12

function target(
    targetEntryNo: number,
    targetNo: number,
    objectOffset: number,
    staticVariables = {},
    masterScopePointNos = [1],
    slaveScopePointNos: number[] = [],
) {
    return {
        pointNo: 1,
        blockNumber: 1,
        shaftPosition: 0,
        targetEntryNo,
        targetNo,
        objectOffset,
        staticVariables,
        masterScopePointNos,
        slaveScopePointNos,
    }
}

function snapshot() {
    const identity = {
        uid,
        semanticSha256,
        format: 'legacy-dies-concrete-unit-configuration',
        schemaVersion: 1,
    }
    const targetObjects = [
        target(3, 0, 301),
        target(4, 0, 201),
        target(8, 0, 401, {
            legacySupplementRawTargetNo: 0,
            legacySupplementType: 1,
            Npoles: 3,
            Nlamels: 12,
        }),
        // Специальный класс той же цели дублирует запись общего класса.
        target(10, 0, 401, {legacySupplementRawTargetNo: 0, legacySupplementType: 1, Npoles: 3}),
        target(
            5,
            0,
            501,
            {
                legacyTransmissionType: 0,
                legacyTransmissionMasterValue: 40,
                legacyTransmissionSlaveValue: 20,
            },
            [2],
            [1],
        ),
        target(
            5,
            1,
            502,
            {
                legacyTransmissionType: 2,
                legacyTransmissionMasterValue: 50,
                legacyTransmissionSlaveValue: 75,
            },
            [1],
            [3],
        ),
        {
            ...target(8, 0, 405, {
                legacySupplementRawTargetNo: 0,
                legacySupplementType: 2,
                Nml: 99,
            }),
            pointNo,
        },
    ]
    const spinFrequencyModels = [
        {pointNo, blockNumber: 1, shaftPosition: 0, fulcrumOffset: 301, shaftOffset: 201},
    ]
    return {identity, targetObjects, spinFrequencyModels}
}

function envelope({identity, ...payload}: ReturnType<typeof snapshot>) {
    return {...identity, configurationJson: JSON.stringify({...identity, ...payload})}
}

describe('параметры оборудования архивной опоры DAT1', () => {
    it('связывает физический номер опоры с целью по смещению и выбирает стороны передач', () => {
        expect(
            parseLegacySpectrumPeakEquipment(envelope(snapshot()), uid, pointNo, semanticSha256),
        ).toEqual({
            bodyCounts: [3],
            transmissions: [
                {kind: 'gear', factor: 20},
                {kind: 'belt', factor: 50},
            ],
        })
    })

    it('отклоняет чужую версию конфигурации во внешнем и внутреннем ответе', () => {
        const response = envelope(snapshot())
        expect(() =>
            parseLegacySpectrumPeakEquipment(response, uid, pointNo, 'B'.repeat(64)),
        ).toThrow('semanticSha256')
        expect(() =>
            parseLegacySpectrumPeakEquipment(
                {
                    ...response,
                    configurationJson: response.configurationJson.replace(
                        semanticSha256,
                        'B'.repeat(64),
                    ),
                },
                uid,
                pointNo,
                semanticSha256,
            ),
        ).toThrow('semanticSha256')
        expect(() =>
            parseLegacySpectrumPeakEquipment(response, uid + 1, pointNo, semanticSha256),
        ).toThrow('uid')
    })

    it('не выводит оборудование при отсутствии однозначной связи опоры или вала', () => {
        const withoutFulcrum = snapshot()
        withoutFulcrum.targetObjects = withoutFulcrum.targetObjects.filter(
            ({targetEntryNo}) => targetEntryNo !== 3,
        )
        expect(
            parseLegacySpectrumPeakEquipment(
                envelope(withoutFulcrum),
                uid,
                pointNo,
                semanticSha256,
            ),
        ).toBeNull()

        const conflictingShaft = snapshot()
        conflictingShaft.targetObjects.push(target(4, 0, 202))
        expect(
            parseLegacySpectrumPeakEquipment(
                envelope(conflictingShaft),
                uid,
                pointNo,
                semanticSha256,
            ),
        ).toBeNull()
    })

    it('пропускает передачу без подтверждения, что опора входит в указанную сторону', () => {
        const data = snapshot()
        data.targetObjects[4]!.slaveScopePointNos = [pointNo]
        expect(
            parseLegacySpectrumPeakEquipment(envelope(data), uid, pointNo, semanticSha256)
                ?.transmissions,
        ).toEqual([{kind: 'belt', factor: 50}])
    })
})
