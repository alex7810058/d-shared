import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {renderHook, waitFor} from '@testing-library/react'
import type {ReactNode} from 'react'
import {MemoryRouter} from 'react-router'
import {afterEach, expect, test, vi} from 'vitest'

import {ActiveAnalyzerProvider} from '@/features/active-analyzer'
import * as analyzers from '@/features/active-analyzer'

import {dataImportRepository} from '../api/data-import-repository'
import {parseCapabilities} from '../api/parsers'
import {useDataImport} from '../hooks/useDataImport'
import {useReception} from '../hooks/useReception'

vi.mock('@/features/equipment-tree', () => ({
    useEquipmentSelection: () => ({
        tab: 'aggregates',
        selected: {kind: 'unit', sourceId: '12', name: 'Насос'},
    }),
}))

afterEach(() => vi.restoreAllMocks())

test.each([true, false])(
    'текущие возможности API СТД-500 не открывают приём одного маршрута: durableReady=%s',
    async (durableReady) => {
        // Профиль из API 6b2e598, std500FrontendHubService.ts:229–245.
        // Проверяется контрактный разрыв; это не ответ работающего сервера.
        const capabilities = {
            frontendApiContractVersion: 1,
            routeBindingReadSupported: durableReady,
            measureRouteAcquisitionSupported: false,
            routedAcquisitionSupported: durableReady,
            routedAcquisitionPersistenceSupported: durableReady,
        }
        vi.spyOn(analyzers, 'getApplicationAnalyzers').mockResolvedValue([
            {
                id: 'type:21',
                deviceTypeCode: 21,
                deviceType: 'STD500',
                name: 'STD-500',
                model: 'STD-500',
                modelId: 21,
                family: 'STD500',
                deviceKey: null,
                transport: null,
            },
        ])
        vi.spyOn(dataImportRepository, 'getDevices').mockResolvedValue([
            {
                id: '4',
                name: 'СТД-500',
                family: 'STD500',
                model: 'СТД-500',
                deviceKey: '787',
                transport: 'USB',
            },
        ])
        vi.spyOn(dataImportRepository, 'getRoutes').mockResolvedValue([
            {id: 8, uid: 12, name: 'Основной', functionCount: 1},
        ])
        vi.spyOn(dataImportRepository, 'getCapabilities').mockResolvedValue(
            parseCapabilities(capabilities, 'STD500'),
        )
        const bindings = vi
            .spyOn(dataImportRepository, 'getBindings')
            .mockResolvedValue([{uid: 12, routeId: 8, deviceKey: '787'}])
        const acquire = vi.spyOn(dataImportRepository, 'acquire')
        const client = new QueryClient({
            defaultOptions: {queries: {retry: false, gcTime: 0}},
        })
        const wrapper = ({children}: {children: ReactNode}) => (
            <QueryClientProvider client={client}>
                <MemoryRouter initialEntries={['/data-import?device=4&route=8']}>
                    <ActiveAnalyzerProvider>{children}</ActiveAnalyzerProvider>
                </MemoryRouter>
            </QueryClientProvider>
        )
        const {result, unmount} = renderHook(
            () => {
                const model = useDataImport()
                const reception = useReception(model.target, model.contextKey)
                return {model, reception}
            },
            {wrapper},
        )
        try {
            await waitFor(() => {
                expect(result.current.model.loading).toBe(false)
                expect(result.current.model.route?.id).toBe(8)
                expect(result.current.model.blockedReason).toBe(
                    'Приём по выбранному маршруту недоступен.',
                )
            })
            await waitFor(() =>
                expect(bindings.mock.calls).toEqual(durableReady ? [['STD500', '787', 12]] : []),
            )
            expect(result.current.model.target).toBeUndefined()
            await result.current.reception.receive()
            expect(acquire).not.toHaveBeenCalled()
            expect(result.current.reception.state).toBe('idle')
        } finally {
            unmount()
            client.clear()
        }
    },
)
