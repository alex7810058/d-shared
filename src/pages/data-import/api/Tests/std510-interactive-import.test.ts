import {afterEach, expect, test, vi} from 'vitest'

import {diezApi} from '@/shared/api'

import {std510InteractiveImport} from '../std510-interactive-import'

afterEach(() => vi.restoreAllMocks())

test('предпросмотр и сохранение передают тот же снимок, решения и подтверждение', async () => {
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (_command, parse) =>
        parse({
            deviceType: 'STD510',
            hubUid: 'hub',
            snapshotSha256: 'a'.repeat(64),
            previewSha256: 'b'.repeat(64),
            status: 'IMPORT_READY',
            sourceReadStatus: 'CAPTURE_PARTIAL',
            unassignedFrameCount: 0,
            measurementCount: 2,
            unresolvedCount: 0,
            skippedCount: 1,
            recordScope: 'unresolved',
            totalRecords: 0,
            offset: 0,
            limit: 100,
            nextOffset: null,
            databaseWrite: false,
            records: [],
        }),
    )
    const args = {
        hubUid: 'hub',
        snapshotSha256: 'a'.repeat(64),
        acceptPartial: true,
        decisions: [{sourceKey: 'one', action: 'skip' as const}],
        offset: 0,
        recordScope: 'unresolved' as const,
    }
    const preview = await std510InteractiveImport.preview(args)
    await std510InteractiveImport.apply(args, preview.previewSha256)
    expect(request.mock.calls[0]?.[0]).toMatchObject({
        method: 'portableModelSourceInteractiveImportPreviewRequest',
        data: {...args, deviceType: 'STD510', recordScope: 'unresolved', limit: 100},
    })
    expect(request.mock.calls[1]?.[0]).toMatchObject({
        method: 'portableModelSourceInteractiveImportApplyRequest',
        data: {...args, expectedPreviewSha256: 'b'.repeat(64)},
    })
})

test('не принимает подтверждение с другой контрольной суммой предпросмотра', async () => {
    vi.spyOn(diezApi, 'request').mockImplementation(async (_command, parse) =>
        parse({
            deviceType: 'STD510',
            hubUid: 'hub',
            snapshotSha256: 'a'.repeat(64),
            previewSha256: 'c'.repeat(64),
            status: 'IMPORTED',
            sourceReadStatus: 'CAPTURE_COMPLETE',
            unassignedFrameCount: 0,
            measurementCount: 1,
            unresolvedCount: 0,
            skippedCount: 0,
            recordScope: 'all',
            totalRecords: 1,
            offset: 0,
            limit: 100,
            nextOffset: null,
            databaseWrite: true,
            records: [],
        }),
    )
    await expect(
        std510InteractiveImport.apply(
            {
                hubUid: 'hub',
                snapshotSha256: 'a'.repeat(64),
                acceptPartial: false,
                decisions: [],
                recordScope: 'all',
                offset: 0,
            },
            'b'.repeat(64),
        ),
    ).rejects.toThrow('Ответ относится к другому снимку или странице')
})
