import {sha256} from '@noble/hashes/sha256'
import {bytesToHex} from '@noble/hashes/utils'
import {beforeEach, expect, test, vi} from 'vitest'

import {apiMethods, type diezApi} from '@/shared/api'

import {exportFalconRoute} from '../falcon-route-export'

const request = vi.hoisted(() => vi.fn<typeof diezApi.request>())
vi.mock('@/shared/api', async (original) => ({
    ...(await original<typeof import('@/shared/api')>()),
    diezApi: {request},
}))
const token = 'a'.repeat(32)
const bytes = new Uint8Array(131073).fill(42)
const ticket = {
    deviceType: 'Falcon',
    hubUid: 'hub-1',
    status: 'EXPORTED',
    measureRouteId: 7,
    fileName: 'Falcon-7.zld',
    exportToken: token,
    byteCount: bytes.length,
    sha256: bytesToHex(sha256(bytes)),
    chunkSize: 131072,
}
const chunk = (offset: number) => {
    const data = bytes.slice(offset, offset + 131072)
    return {
        deviceType: 'Falcon',
        hubUid: 'hub-1',
        exportToken: token,
        offset,
        byteCount: data.length,
        complete: offset + data.length === bytes.length,
        dataBase64: btoa(Array.from(data, (n) => String.fromCharCode(n)).join('')),
    }
}
beforeEach(() => {
    request.mockReset()
})
function mockApi(
    change?: (method: string, value: Record<string, unknown>) => Record<string, unknown>,
    beforeRelease?: Promise<void>,
) {
    request.mockImplementation(async (command, parse) => {
        const method = command.method
        if (method === apiMethods.falconModelArchiveReleaseRequest) await beforeRelease
        const data = command.data as {offset?: number}
        const value =
            method === apiMethods.falconModelRouteExportRequest
                ? ticket
                : method === apiMethods.falconModelArchiveChunkRequest
                  ? chunk(data.offset ?? 0)
                  : {deviceType: 'Falcon', hubUid: 'hub-1', status: 'RELEASED', exportToken: token}
        return parse(change?.(method, value) ?? value)
    })
}
test('скачивает блоки по порядку, сверяет хеш и освобождает файл', async () => {
    mockApi()
    const result = await exportFalconRoute({measureRouteId: 7, routeName: 'Обход'}, () => true)
    expect(result.fileName).toBe('Falcon-7.zld')
    expect(result.blob.size).toBe(bytes.length)
    expect(request.mock.calls.map(([c]) => c.method)).toEqual([
        apiMethods.falconModelRouteExportRequest,
        apiMethods.falconModelArchiveChunkRequest,
        apiMethods.falconModelArchiveChunkRequest,
        apiMethods.falconModelArchiveReleaseRequest,
    ])
    expect(request.mock.calls[0]?.[0].data).toEqual({
        measureRouteId: 7,
        settings: {routeName: 'Обход'},
    })
    expect(request.mock.calls[2]?.[0].data).toEqual({
        hubUid: 'hub-1',
        exportToken: token,
        offset: 131072,
    })
})

test('экспортирует состав с контуром без идентификатора одного маршрута в ответе', async () => {
    mockApi((method, value) => {
        if (method !== apiMethods.falconModelRouteExportRequest) return value
        const {measureRouteId: _ignored, ...taskTicket} = value
        return {...taskTicket, fileName: 'Falcon-task.zld'}
    })
    const items = [
        {kind: 'contour' as const, unitUid: 2, mode: 31 as const, pointNo: 3},
        {kind: 'route' as const, unitUid: 1, measureRouteId: 7},
    ]
    const result = await exportFalconRoute({items, routeName: 'Обход'}, () => true)
    expect(result.fileName).toBe('Falcon-task.zld')
    expect(request.mock.calls[0]?.[0].data).toEqual({items, settings: {routeName: 'Обход'}})
    expect(request.mock.calls.at(-1)?.[0].method).toBe(apiMethods.falconModelArchiveReleaseRequest)
})

test('отклоняет результат другого Hub и не отправляет туда команды', async () => {
    mockApi()
    await expect(
        exportFalconRoute(
            {measureRouteId: 7, routeName: 'Обход', hubUid: 'выбранный-hub'},
            () => true,
        ),
    ).rejects.toThrow('Hub вернул файл другого маршрута Falcon')
    expect(request).toHaveBeenCalledTimes(1)
})

test('выдаёт готовый архив до ответа об освобождении файла', async () => {
    let finishRelease!: () => void
    const release = new Promise<void>((resolve) => {
        finishRelease = resolve
    })
    mockApi(undefined, release)
    const downloaded = vi.fn<(file: {fileName: string; blob: Blob}) => void>()
    const exportResult = exportFalconRoute(
        {measureRouteId: 7, routeName: 'Обход'},
        () => true,
    ).then(downloaded)
    try {
        await vi.waitFor(() =>
            expect(downloaded).toHaveBeenCalledWith(
                expect.objectContaining({fileName: 'Falcon-7.zld'}),
            ),
        )
    } finally {
        finishRelease()
        await exportResult
    }
})

test.each(['hubUid', 'exportToken', 'offset', 'byteCount', 'complete', 'dataBase64'])(
    'отклоняет повреждённый блок: %s и освобождает файл',
    async (field) => {
        mockApi((method, value) =>
            method === apiMethods.falconModelArchiveChunkRequest
                ? {
                      ...value,
                      [field]:
                          field === 'complete'
                              ? true
                              : field === 'dataBase64'
                                ? 'AA=='
                                : field === 'offset' || field === 'byteCount'
                                  ? 1
                                  : field === 'exportToken'
                                    ? 'b'.repeat(32)
                                    : 'wrong',
                  }
                : value,
        )
        await expect(
            exportFalconRoute({measureRouteId: 7, routeName: 'Обход'}, () => true),
        ).rejects.toThrow('Hub вернул некорректный блок файла Falcon')
        expect(request.mock.calls.at(-1)?.[0].method).toBe(
            apiMethods.falconModelArchiveReleaseRequest,
        )
    },
)
test('ошибка хеша и отмена освобождают файл, ошибка освобождения не маскирует исходную', async () => {
    mockApi((method, value) =>
        method === apiMethods.falconModelRouteExportRequest
            ? {...value, sha256: '0'.repeat(64)}
            : value,
    )
    await expect(
        exportFalconRoute({measureRouteId: 7, routeName: 'Обход'}, () => true),
    ).rejects.toThrow(/сумм/i)
    let active = true
    mockApi((method, value) => {
        if (method === apiMethods.falconModelRouteExportRequest) active = false
        if (method === apiMethods.falconModelArchiveReleaseRequest) throw new Error('release')
        return value
    })
    await expect(
        exportFalconRoute({measureRouteId: 7, routeName: 'Обход'}, () => active),
    ).rejects.toThrow(/отмен/i)
    expect(request.mock.calls.at(-1)?.[0].method).toBe(apiMethods.falconModelArchiveReleaseRequest)
})
