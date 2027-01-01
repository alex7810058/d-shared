import {expect, test} from 'vitest'

import {parseStd500Snapshot} from '../std500-snapshot'

const snapshot = {
    isSuccess: true,
    blockReasons: [],
    deviceReport: {
        readOnly: true,
        persistencePerformed: false,
        hasMeasurementPayload: true,
        snapshotSha256: 'a'.repeat(64),
        routedDataReplies: 2,
        unroutedDataReplies: 1,
        routedAttempts: [{status: 'DATA', rawPayloadBase64: 'YWJj'}],
        unroutedAttempts: [],
    },
}

test('сохраняет исходный снимок и отличает неподтверждённый ответ', () => {
    expect(parseStd500Snapshot(snapshot).deviceReport.routedAttempts).toEqual(
        snapshot.deviceReport.routedAttempts,
    )
    expect(() =>
        parseStd500Snapshot({
            ...snapshot,
            deviceReport: {...snapshot.deviceReport, readOnly: false},
        }),
    ).toThrow(/./)
    expect(() =>
        parseStd500Snapshot({
            ...snapshot,
            deviceReport: {...snapshot.deviceReport, snapshotSha256: ''},
        }),
    ).toThrow(/./)
})
