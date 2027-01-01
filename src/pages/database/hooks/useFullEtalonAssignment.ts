import {useMutation, useQueryClient} from '@tanstack/react-query'

import {queryKeys} from '@/shared/api'

import {fullEtalonAssignmentApi, type FullEtalonAssignmentPlan} from '../api/full-etalon-assignment'

/** Привязывает полное присваивание к выбранному агрегату и обновляет данные его экранов. */
export function useFullEtalonAssignment(targetUnitId: number, isCurrent: () => boolean) {
    const client = useQueryClient()
    const apply = useMutation({
        mutationKey: queryKeys.database.applyFullEtalonAssignment(targetUnitId),
        mutationFn: (plan: FullEtalonAssignmentPlan) => {
            if (!isCurrent()) throw Error('Сессия изменилась.')
            return fullEtalonAssignmentApi.apply(plan)
        },
        networkMode: 'always',
        retry: false,
    })
    return {
        preview: (source: {etalonId: number; expectedRevision: number}) =>
            fullEtalonAssignmentApi.preview({...source, targetUnitId}),
        apply: apply.mutateAsync,
        verify: fullEtalonAssignmentApi.verify,
        invalidateQueries: () =>
            Promise.allSettled(
                [
                    queryKeys.equipment.units,
                    queryKeys.equipment.schemeImages(targetUnitId),
                    queryKeys.equipment.legacyTreeState(targetUnitId),
                    queryKeys.home.aggregateScheme(targetUnitId),
                    queryKeys.home.concreteConfiguration(targetUnitId),
                    queryKeys.home.diagnosisHistory(targetUnitId),
                    queryKeys.home.diagnosisRuns(targetUnitId),
                    queryKeys.home.latestDiagnosis(targetUnitId),
                    queryKeys.database.etalonExchangeRoutes('unit', targetUnitId),
                    queryKeys.routesEditor.list(targetUnitId, false),
                    queryKeys.routesEditor.std500Fulcrums(targetUnitId),
                    queryKeys.routesEditor.std500WorkingBaseRoutes(targetUnitId),
                    queryKeys.home.bearingHarmonicsConfiguration(targetUnitId),
                    queryKeys.database.aggregateTemplate(targetUnitId),
                    queryKeys.dataImport.routes(targetUnitId),
                    queryKeys.dataImport.bindingsRoot,
                ].map((queryKey) => client.invalidateQueries({queryKey})),
            ),
    }
}
