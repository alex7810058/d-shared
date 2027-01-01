import {useQuery} from '@tanstack/react-query'

import {queryKeys} from '@/shared/api'

import {routesRepository} from '../../../api/routes-repository'
import type {RoutesPageModel} from '../../../hooks/useRoutes'
import {calculationStandardFamily} from '../../std500/model/calculation-standard-family'
import {getStd510CalculationCapabilities} from '../api/std510-calculation-repository'
import {
    calculationDraftFamily,
    findCalculationSourceRoute,
    readStd510CalculationDraft,
} from '../model/std510-calculation'

/** Определяет доступность правки и подбирает источник сохранённого маршрута. */
export function useStd510CalculationOptions(page: RoutesPageModel, uid: number) {
    const base =
        page.route &&
        !calculationStandardFamily(page.route.raw) &&
        !page.unavailable &&
        !page.calculationReadOnly
            ? readStd510CalculationDraft(page.route)
            : null
    const family = base ? calculationDraftFamily(base) : 'STD510'
    const capabilities = useQuery({
        queryKey: queryKeys.routesEditor.diagnosticCapabilities,
        queryFn: () => getStd510CalculationCapabilities(),
        enabled: !!page.sessionId && !!base,
        retry: false,
    })
    const measure = useQuery({
        queryKey: queryKeys.routesEditor.list(uid, false),
        queryFn: () => routesRepository.getRoutes(uid),
        enabled: !!base && capabilities.data?.editable === true,
        retry: false,
    })
    const source =
        base &&
        capabilities.data?.editable === true &&
        measure.data &&
        findCalculationSourceRoute(base, measure.data, family, page.routes.data)
    const editable =
        base &&
        source &&
        base.items.every((item) =>
            source.items.some(({id, kind}) => id === item.id && !!item.diagnosisConfig[kind]),
        )
    const failed = page.routes.isError || (base && (capabilities.isError || measure.isError))
    const loading = capabilities.isPending || (capabilities.data?.editable && measure.isPending)
    let message: {tone: 'partial' | 'loading'; title: string; retry?: () => void} | undefined
    if (page.route) {
        if (failed) {
            message = {
                tone: 'partial',
                title: 'Не удалось обновить данные расчётного маршрута',
                retry: () => {
                    if (page.routes.isError) void page.routes.refetch()
                    if (capabilities.isError) void capabilities.refetch()
                    if (measure.isError) void measure.refetch()
                },
            }
        } else if (page.unavailable) {
            message = {
                tone: 'partial',
                title: 'Расчётный маршрут отсутствует в списке',
                retry: () => void page.routes.refetch(),
            }
        } else if (base && loading) {
            message = {tone: 'loading', title: 'Проверка доступности редактирования…'}
        } else if (base && capabilities.data?.editable && !editable) {
            message = {
                tone: 'partial',
                title: `Связанные измерительные сигналы ${family === 'STD500' ? 'СТД-500' : 'СТД-510'} недоступны`,
            }
        }
    }
    return {existing: editable ? {base, source} : null, message}
}
