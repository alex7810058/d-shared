import {afterEach, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'

import {wireRoute} from '../../Tests/fixtures'
import {serverPreviewResponse} from '../../Tests/server-preview-fixture'
const generated = serverPreviewResponse(wireRoute, [1]).measureRoute
const savedEditorRoute = {
    ...wireRoute,
    ...generated,
    items: generated.items.map((item, index) => ({...item, id: index + 1})),
}
import {prepareIdentityRepair, saveIdentityRepair} from '../identity-repair'
import {parseRoutes} from '../parsers'

const source = () => parseRoutes([structuredClone(savedEditorRoute)], 12)[0]!
afterEach(() => vi.restoreAllMocks())

test('подготавливает исправление и записывает только после подтверждения с SHA', async () => {
    const route = source()
    const repaired = structuredClone(route.raw) as unknown as typeof savedEditorRoute
    repaired.items.forEach((item) => {
        item.measurementConfig.standard.legacyAggregateIdentity = 'NEW'
    })
    const calls: string[] = []
    let stored: unknown = route.raw
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) => {
        calls.push(request.method)
        if (request.method === apiMethods.getMeasureRoutes) return parse([stored])
        if (request.method === apiMethods.std500RouteEditorMutationRequest)
            return parse({
                measureRoute: repaired,
                sourceRouteSha256: 'a'.repeat(64),
                deviceWritePerformed: false,
                identityReconciliation: {
                    previousIdentity: '2',
                    authoritativeIdentity: 'NEW',
                    changedItems: repaired.items.length,
                    deviceWritePerformed: false,
                    requiresDbSave: true,
                    loadedDeviceBindingWillBeMarkedStale: true,
                },
            })
        expect(request.data).toMatchObject({expectedSourceRouteSha256: 'a'.repeat(64)})
        stored = repaired
        return parse({
            isSuccess: true,
            identityReconciled: true,
            measureRoutesSaved: 1,
            measureRouteItemsSaved: repaired.items.length,
            measureRouteItemsDeleted: 0,
            deviceWritePerformed: false,
            saveIsUpload: false,
        })
    })
    const prepared = await prepareIdentityRepair(route)
    expect(calls).not.toContain(apiMethods.std500RouteSaveRequest)
    const saved = await saveIdentityRepair(prepared)
    expect(saved.items[0]!.measurementConfig.standard!.legacyAggregateIdentity).toBe('NEW')
})

test('не принимает исправление с изменением других полей', async () => {
    const route = source()
    const changed = structuredClone(route.raw) as unknown as typeof savedEditorRoute
    changed.name = 'Другое название'
    changed.items.forEach((item) => {
        item.measurementConfig.standard.legacyAggregateIdentity = 'NEW'
    })
    vi.spyOn(diezApi, 'request').mockImplementation(async (request, parse) =>
        request.method === apiMethods.getMeasureRoutes
            ? parse([route.raw])
            : parse({
                  measureRoute: changed,
                  sourceRouteSha256: 'a'.repeat(64),
                  deviceWritePerformed: false,
                  identityReconciliation: {
                      previousIdentity: '2',
                      authoritativeIdentity: 'NEW',
                      changedItems: changed.items.length,
                      deviceWritePerformed: false,
                      requiresDbSave: true,
                      loadedDeviceBindingWillBeMarkedStale: true,
                  },
              }),
    )
    await expect(prepareIdentityRepair(route)).rejects.toThrow('другие данные')
})
