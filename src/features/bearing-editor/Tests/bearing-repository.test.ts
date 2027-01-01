import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {apiIfaces, apiMethods, diezApi, RequestContextChangedError} from '@/shared/api'

import {bearingRepository} from '../api/bearing-repository'
import {emptyBearing, toDto} from '../model/mappers'

afterEach(() => {
    vi.restoreAllMocks()
    useSessionStore.setState({sessionId: null})
})

test('при смене сессии во время проверки версии API подшипник не записывается', async () => {
    useSessionStore.setState({sessionId: Symbol()})
    const original = {
        id: 3,
        name: 'Старая модель',
        parent_id: 12,
        details: null,
        catalog_id: 5,
        deleted_at: null,
        path: null,
        order_index: 0,
    }
    const dto = toDto({...emptyBearing(), name: 'Новая модель'}, 5, 15, {selected: original})
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        if (command.method !== apiMethods.getCapabilities) throw Error('Запись в новой сессии')
        useSessionStore.setState({sessionId: Symbol()})
        return parse({catalogItemExpectedVersion: true})
    })
    await expect(bearingRepository.update(original, dto)).rejects.toBeInstanceOf(
        RequestContextChangedError,
    )
    expect(request).toHaveBeenCalledOnce()
})

test.each([true, false])(
    'передаёт исходные поля модели с учётом версии API (%s)',
    async (supported) => {
        const original = {
            id: 3,
            name: 'Старая модель',
            parent_id: 12,
            details: {d_in_mm: 30, kind: 'rolling'},
            catalog_id: 5,
            deleted_at: null,
            path: null,
            order_index: 0,
        }
        const dto = toDto({...emptyBearing(), name: 'Новая модель', d_in_mm: '40'}, 5, 15, {
            selected: original,
        })
        const request = vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
            if (command.method === apiMethods.getCapabilities)
                return parse({catalogItemExpectedVersion: supported})
            throw new Error('CATALOG_ITEM_STALE')
        })
        await expect(bearingRepository.update(original, dto)).rejects.toThrow('CATALOG_ITEM_STALE')
        expect(request).toHaveBeenLastCalledWith(
            {
                iface: apiIfaces.catalogItem,
                method: apiMethods.update,
                data: {
                    id: 3,
                    name: dto.name,
                    parent_id: 15,
                    details: dto.details,
                    ...(supported
                        ? {
                              expected: {
                                  name: original.name,
                                  parent_id: original.parent_id,
                                  details: original.details,
                              },
                          }
                        : {}),
                },
            },
            expect.any(Function),
            expect.objectContaining({isCurrent: expect.any(Function)}),
        )
        const isCurrent = request.mock.calls.at(-1)?.[2]?.isCurrent
        expect(isCurrent?.()).toBe(true)
        useSessionStore.setState({sessionId: Symbol()})
        expect(isCurrent?.()).toBe(false)
    },
)
