import {useQuery} from '@tanstack/react-query'
import {useEffect} from 'react'
import {toast} from 'sonner'

import {queryKeys} from '@/shared/api'

import {catalogsRepository} from '../api/catalogs-repository'

/** Загружает цели правил для всех групп и предупреждает о неполном отборе по цели. */
export function useParameterRuleTargets(enabled: boolean, filtering: boolean) {
    const rules = useQuery({
        queryKey: queryKeys.catalogs.parameterRuleTargets,
        queryFn: catalogsRepository.getParameterRuleTargets,
        enabled,
        retry: false,
    })
    const warn = enabled && filtering && rules.isError
    useEffect(() => {
        if (warn)
            toast.warning(
                'Не удалось загрузить правила. Фильтр учитывает только собственные цели параметров.',
                {id: 'parameter-rule-targets'},
            )
    }, [warn])
    return {
        targets: rules.isError ? undefined : rules.data,
        loading: enabled && filtering && rules.isPending,
    }
}
