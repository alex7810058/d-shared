import {expect, vi} from 'vitest'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import type {MeasureRoute} from '../model/types'

/** Подменяет удаление маршрута с диагностической связью и отдельную сверку по ID. */
export function mockLinkedRouteDelete(
    route: Pick<MeasureRoute, 'uid' | 'id' | 'name' | 'routeTypeId'> & {
        targetDeviceTypeCode: number
        items: {id: number}[]
    },
    remove: () => void,
    readTarget: () => unknown[],
    loseReceipt: boolean,
) {
    const target = {uid: route.uid, measureRouteId: route.id}
    const metadata = {
        ...target,
        stage: 'route48-full-measure-route-delete-v1',
        success: true,
        sourceSemanticSha256: 'a'.repeat(64),
        deviceCommandsSent: [],
        deviceIoStarted: false,
        deletionMode: 'logical-tombstone-preserve-history',
    }
    const spy = vi.spyOn(diezApi, 'request')
    const previous = spy.getMockImplementation()!
    const apply = vi.fn<typeof remove>(remove)
    const verify = vi.fn<typeof readTarget>(readTarget)
    spy.mockImplementation(async (request, parse, options) => {
        if (request.iface !== apiIfaces.hub) return previous(request, parse, options)
        switch (request.method) {
            case apiMethods.previewDeleteMeasureRoute:
                expect(request.data).toEqual(target)
                return parse({
                    ...metadata,
                    phase: 'preview',
                    readOnly: true,
                    routeName: route.name,
                    routeTypeId: route.routeTypeId,
                    targetDeviceTypeCode: route.targetDeviceTypeCode,
                    itemIds: route.items.map(({id}) => id),
                    itemCount: route.items.length,
                    bindingCount: 1,
                    diagnosisRouteReferences: [18],
                    diagnosisRouteItemReferences: [81],
                    canDelete: true,
                    historicalReferencesPreserved: true,
                    databaseWriteCommandsSent: [],
                })
            case apiMethods.applyDeleteMeasureRoute:
                expect(request.data).toEqual({
                    ...target,
                    expectedSourceSemanticSha256: metadata.sourceSemanticSha256,
                    confirmation: 'DELETE_MEASURE_ROUTE',
                })
                apply()
                if (loseReceipt) throw new Error('TIMEOUT')
                return parse({
                    ...metadata,
                    phase: 'apply-readback',
                    deletedRouteId: route.id,
                    routeDeleted: true,
                    measureRoutesDeleted: 1,
                    measureRouteItemsDeleted: 0,
                    measureRouteDeviceBindingsDeleted: 0,
                    apiWriteReturned: true,
                    exactReadback: true,
                    routeSoftDeleted: true,
                    historicalMeasureRouteItemsPreserved: route.items.length,
                    diagnosisRouteReferencesPreserved: 1,
                    diagnosisRouteItemReferencesPreserved: 1,
                    databaseWriteCommandsSent: ['tombstoneMeasureRoutePreservingDiagnosis'],
                    automaticRetryAllowed: false,
                    automaticResendAllowed: false,
                })
            case apiMethods.getMeasureRoutes:
                expect(request.data).toEqual({uid: route.uid, ids: [route.id]})
                return parse(verify())
            default:
                return previous(request, parse, options)
        }
    })
    return {apply, verify}
}
