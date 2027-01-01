import {act, renderHook, waitFor} from '@testing-library/react'
import {expect, test} from 'vitest'

import {AppProviders} from '@/app/providers'
import {useSessionStore} from '@/entities/session'
import {apiMethods} from '@/shared/api'

import {useRouteDraft} from '../../../hooks/useRouteDraft'
import type {EditorMutation} from '../../../model/editor-mutation'
import type {MeasureRoute} from '../../../model/types'
import {requests, respondWith, savedEditorRoute} from '../../../Tests/editor-flow-fixture'
import {serverPreviewResponse} from '../../../Tests/server-preview-fixture'

const additions: EditorMutation[] = [
    {action: 'add-fulcrum-standard', targetFulcrumNo: 2},
    {action: 'add-direction-standard', targetFulcrumNo: 2, targetDirection: 'Vert'},
    {action: 'add-function', targetFulcrumNo: 2, targetDirection: 'Vert', mode: 'Ordinary'},
]
const deletions: EditorMutation[] = [
    {action: 'delete-item', targetItemId: 81},
    {action: 'delete-direction', targetFulcrumNo: 1, targetDirection: 'Horz'},
    {action: 'delete-fulcrum', targetFulcrumNo: 1},
]

test.each([...additions, ...deletions])(
    '$action сохраняет исходные параметры соседей и не записывает маршрут',
    async (mutation) => {
        const raw = {
            ...savedEditorRoute,
            items: serverPreviewResponse(savedEditorRoute, [1, 3]).measureRoute.items.map(
                (item, index) => ({
                    ...item,
                    id: 81 + index,
                    sortOrder: 10 + index,
                    measurementConfig: {
                        standard: {
                            ...item.measurementConfig.standard,
                            comment: `Комментарий ${index}`,
                            warnLimit: 7,
                            alarmLimit: 11,
                        },
                    },
                }),
            ),
        }
        const source: MeasureRoute = {
            ...raw,
            raw: {...raw, routeContractVersion: 5},
            items: raw.items.map((item) => ({...item, raw: item})),
        }
        respondWith((route, action) => {
            if (action.action.startsWith('add-')) {
                const generated = serverPreviewResponse(route, [2]).measureRoute.items.filter(
                    (item) => {
                        const body = item.measurementConfig.standard
                        return (
                            action.action === 'add-fulcrum-standard' ||
                            (body.direction === action.targetDirection &&
                                (action.action !== 'add-function' || body.mode === action.mode))
                        )
                    },
                )
                return {
                    ...route,
                    items: [
                        ...route.items.map((item) => ({
                            ...item,
                            measurementConfig: {
                                standard: {
                                    ...item.measurementConfig.standard,
                                    comment: 'Пересобрано API',
                                    warnLimit: 0,
                                    alarmLimit: 0,
                                },
                            },
                        })),
                        ...generated,
                    ],
                }
            }
            return {
                ...route,
                items: route.items
                    .filter((item) =>
                        action.action === 'delete-item'
                            ? item.id !== action.targetItemId
                            : action.action === 'delete-direction'
                              ? !(
                                    item.measurementConfig.standard.fulcrumNo ===
                                        action.targetFulcrumNo &&
                                    item.measurementConfig.standard.direction ===
                                        action.targetDirection
                                )
                              : item.measurementConfig.standard.fulcrumNo !==
                                action.targetFulcrumNo,
                    )
                    .map((item, index) => ({
                        ...item,
                        sortOrder: index,
                        measurementConfig: {
                            standard: {
                                ...item.measurementConfig.standard,
                                comment: 'Пересобрано API',
                                warnLimit: 0,
                                alarmLimit: 0,
                            },
                        },
                    })),
            }
        })
        useSessionStore
            .getState()
            .setSession({user: {id: 1, login: 'test', name: 'Оператор'}, token: 'test'})
        const {result} = renderHook(() => useRouteDraft(source, true, false), {
            wrapper: AppProviders,
        })
        await waitFor(() => expect(result.current.reason).toBe(''))
        await act(async () => {
            expect(await result.current.mutate(mutation)).toBeDefined()
        })
        const expectedCounts = {
            'add-fulcrum-standard': 15,
            'add-direction-standard': 12,
            'add-function': 11,
            'delete-item': 9,
            'delete-direction': 8,
            'delete-fulcrum': 5,
        }
        expect(result.current.draft.items).toHaveLength(
            expectedCounts[mutation.action as keyof typeof expectedCounts],
        )
        const expectedInputItems = mutation.action.startsWith('add-') ? [] : raw.items
        expect(
            requests.find(
                (request) => request.method === apiMethods.std500RouteEditorMutationRequest,
            )?.data,
        ).toMatchObject({measureRoute: {items: expectedInputItems}})
        const neighbors = mutation.action.startsWith('add-')
            ? source.items
            : source.items.filter((item) => item.id >= 86)
        for (const neighbor of neighbors)
            expect(result.current.draft.items.find((item) => item.id === neighbor.id)).toEqual(
                neighbor,
            )
        expect(new Set(result.current.draft.items.map((item) => item.id)).size).toBe(
            result.current.draft.items.length,
        )
        expect(
            requests.filter((request) => request.method === apiMethods.std500RouteSaveRequest),
        ).toHaveLength(0)
    },
)
