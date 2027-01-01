import {afterEach, expect, test, vi} from 'vitest'

import {diezApi} from '@/shared/api'

import {knownRouteSelections, verifyExchangeRoutes} from '../api/etalon-update-routes'
import {type WorkingRoutesRead} from '../model/etalon-update-routes'

const sha = 'A'.repeat(64)
const route = {
    uid: 12,
    name: 'Маршрут',
    routeTypeId: 6,
    hadDeviceSnapshot: false,
    hasExternalDeviceBinding: false,
    externalDeviceBindingSha256: sha,
    header: {targetDeviceTypeCode: null, std3300EditorConfig: null},
    routeContentSha256: sha,
    items: [],
}
const working: WorkingRoutesRead = {
    contractVersion: 'dies-etalon-r15h-three-route-copy.v1',
    operation: 'readback',
    kind: 'unit',
    id: 12,
    routeSha256: sha,
    readOnly: true,
    databaseWritePerformed: false,
    routes: [
        {...route, id: 10, deletedAt: null},
        {...route, id: 20, deletedAt: null},
        {...route, id: 30, deletedAt: '2026-10-10'},
    ],
}

test('подставляет сохранённые позиции маршрутов независимо от порядка их выдачи', () => {
    expect(knownRouteSelections(working)).toBeUndefined()
    expect(
        knownRouteSelections({
            ...working,
            workingRouteSlots: [
                {slot: 2, workingRouteId: 10},
                {slot: 1, workingRouteId: null},
                {slot: 0, workingRouteId: 20},
            ],
        }),
    ).toEqual(['20', 'empty', '10'])
})

test.each([10, 30, 99])(
    'не подставляет карту с повторным, архивным или неизвестным маршрутом %i',
    (id) => {
        expect(
            knownRouteSelections({
                ...working,
                workingRouteSlots: [
                    {slot: 0, workingRouteId: 10},
                    {slot: 1, workingRouteId: null},
                    {slot: 2, workingRouteId: id},
                ],
            }),
        ).toBeUndefined()
    },
)

afterEach(() => {
    vi.restoreAllMocks()
})

test.each([true, false])(
    'сверяет записанную позицию после архивации маршрута, позиции совпали — %s',
    async (matches) => {
        const slots = [0, 1, 2] as const
        const saved = {
            ...working,
            routes: working.routes.map((item) =>
                item.id === 10 ? {...item, deletedAt: '2026-12-23'} : item,
            ),
            workingRouteSlots: slots.map((slot) => ({
                slot,
                workingRouteId: slot === (matches ? 1 : 0) ? 20 : null,
            })),
        }
        vi.spyOn(diezApi, 'request').mockImplementation(async (_, parse) => parse(saved))
        const sourceModes = slots.map((slot) => ({
            slot,
            sourceRouteId: slot === 1 ? 401 : null,
            sourceRouteTypeId: slot === 1 ? 6 : null,
            sourceItemCount: 0,
        }))
        const result = await verifyExchangeRoutes(
            {
                working,
                etalon: {
                    ...working,
                    kind: 'etalon',
                    id: 8,
                    revision: 1,
                    initialized: true,
                    sourceUnitId: 2,
                    unassignedRoutesCount: 0,
                    unassignedRoutesSha256: sha,
                    modes: sourceModes.map((mode) => ({
                        slot: mode.slot,
                        routeId: mode.sourceRouteId,
                        routeTypeId: mode.sourceRouteTypeId,
                        name: '',
                        header: null,
                        itemCount: 0,
                    })),
                },
                slots: slots.map((slot) => ({
                    slot,
                    targetRouteId: [10, 20, null][slot] ?? null,
                    routeTypeId: slot === 2 ? null : 6,
                    confirmEmptySourceClear: slot === 0,
                })),
            },
            {
                stage: 'Route',
                wouldChangeCount: 1,
                skipReason: null,
                sourceRoutesSha256: sha,
                beforeWorkingRoutesSha256: sha,
                externalDeviceBindingsUntouched: true,
                sourceModes,
                modeOperations: sourceModes.map((mode) => ({
                    ...mode,
                    action: mode.slot === 0 ? 'archive' : 'no-op',
                    routeTypeId: mode.slot === 2 ? null : 6,
                    targetRouteId: [10, 20, null][mode.slot] ?? null,
                })),
            },
            false,
            [],
        )
        expect(result.matches).toBe(matches)
    },
)
