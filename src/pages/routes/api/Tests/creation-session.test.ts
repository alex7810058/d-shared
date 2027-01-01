import {afterEach, expect, test, vi} from 'vitest'

import {useSessionStore} from '@/entities/session'
import {diezApi} from '@/shared/api'

import type {MeasureRoute} from '../../model/types'
import {creationRepository} from '../creation-repository'
import {routesRepository} from '../routes-repository'

afterEach(() => {
    useSessionStore.getState().clearSession()
    vi.restoreAllMocks()
})

test.each(['STD500', 'STD510', 'FALCON', 'STD3300'] as const)(
    '%s не записывает новый маршрут после смены сессии во время предварительного чтения',
    async (family) => {
        useSessionStore
            .getState()
            .setSession({user: {id: 1, login: 'first', name: 'Первый'}, token: 'first'})
        const sessionId = useSessionStore.getState().sessionId
        const current = () => useSessionStore.getState().sessionId === sessionId
        let releaseRead!: (routes: MeasureRoute[]) => void
        const pendingRead = new Promise<MeasureRoute[]>((resolve) => {
            releaseRead = resolve
        })
        vi.spyOn(creationRepository, 'getModels').mockResolvedValue([{id: 7, name: family, family}])
        vi.spyOn(creationRepository, 'getStd3300Capabilities').mockResolvedValue(true)
        vi.spyOn(routesRepository, 'getTypes').mockResolvedValue([{id: 17, name: 'Основной'}])
        vi.spyOn(routesRepository, 'getRoutes').mockReturnValue(pendingRead)
        const request = vi
            .spyOn(diezApi, 'request')
            .mockRejectedValue(new Error('Запись отправлена'))
        const input = {uid: 12, modelId: 7, routeTypeId: 17, name: 'Маршрут', family}
        const operation = (
            family === 'STD3300'
                ? creationRepository.create(
                      {
                          ...input,
                          template: 'standard',
                          groups: [{fulcrumNo: 1, direction: 'Vert'}],
                          config: {
                              usedChannels: 1,
                              channelSensitivity1: null,
                              channelSensitivity2: null,
                          },
                      },
                      current,
                  )
                : family === 'STD500'
                  ? creationRepository.createEmpty({...input, family}, current)
                  : creationRepository.createManual({...input, family}, current)
        ).catch((error: unknown) => error)

        useSessionStore.getState().clearSession()
        useSessionStore
            .getState()
            .setSession({user: {id: 2, login: 'second', name: 'Второй'}, token: 'second'})
        releaseRead([])

        const error = await operation
        expect(request).not.toHaveBeenCalled()
        expect(error).toBeInstanceOf(Error)
        expect((error as Error).message).toBe('Рабочая сессия завершилась')
    },
)
