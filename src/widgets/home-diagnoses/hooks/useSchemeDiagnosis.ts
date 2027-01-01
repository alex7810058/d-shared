import {useQuery} from '@tanstack/react-query'
import {useMemo, useState} from 'react'

import {parseAggregateConfiguration} from '@/entities/aggregate'
import {diagnosisTargetsRepository} from '@/entities/diagnosis/api/diagnosis-targets-repository'
import {
    isModernDiagnosis,
    resolveDiagnosisTargets,
    resolveParameterTargets,
} from '@/entities/diagnosis/utils/diagnosis-targets'
import {queryKeys} from '@/shared/api'

import type {Diagnosis, SchemeTarget} from '../model/diagnosis'
import {parametersForSelection} from '../utils/utils'

function readSchemeUnit(uid: number, rows?: unknown[]) {
    if (!rows) return null
    try {
        return parseAggregateConfiguration(rows, uid)
    } catch {
        return null
    }
}

function useSchemeSources(
    uid: number,
    needsTargets: boolean,
    needsParameters: boolean,
    modern: boolean,
    rows?: unknown[],
) {
    const requested = needsTargets || needsParameters
    const configuration = useQuery({
        queryKey: queryKeys.home.concreteConfiguration(uid),
        queryFn: () => diagnosisTargetsRepository.configuration(uid),
        enabled: !modern && requested,
        retry: false,
    })
    const graph = useQuery({
        queryKey: queryKeys.home.stateGraph,
        queryFn: diagnosisTargetsRepository.graph,
        enabled: needsTargets,
        retry: false,
    })
    const catalog = useQuery({
        queryKey: queryKeys.home.parameterTargets,
        queryFn: diagnosisTargetsRepository.parameters,
        enabled: needsParameters,
        retry: false,
    })
    const unit = useMemo(
        () => (requested ? readSchemeUnit(uid, rows) : null),
        [rows, uid, requested],
    )
    const config = modern ? undefined : configuration.data
    function status(enabled: boolean, query: {isPending: boolean; isError: boolean}) {
        return {
            pending: enabled && (query.isPending || (!modern && configuration.isPending)),
            error:
                enabled &&
                (query.isError || (!modern && configuration.isError) || (!!rows && !unit)),
        }
    }
    const targets = status(needsTargets, graph)
    const parameters = status(needsParameters, catalog)
    return {
        unit: modern || config ? unit : null,
        config,
        graph: graph.data,
        catalog: catalog.data,
        pending: targets.pending,
        error: targets.error,
        parametersPending: parameters.pending,
        parametersUnavailable: parameters.error,
        retry: () => {
            if (!modern) void configuration.refetch()
            void graph.refetch()
        },
    }
}

/** Загружает связи независимо от схемы и удерживает окно только для выбранного диагноза. */
export function useSchemeDiagnosis(
    uid: number,
    blocks: Diagnosis['blocks'],
    parameters: NonNullable<Diagnosis['parameters']>,
    rows?: unknown[],
) {
    const needsTargets = blocks.some((b) => b.defects.some((d) => d.source))
    const needsParameters = parameters.some((p) => p.source)
    const {
        unit,
        config,
        graph,
        catalog,
        pending,
        error,
        parametersPending,
        parametersUnavailable,
        retry,
    } = useSchemeSources(uid, needsTargets, needsParameters, isModernDiagnosis(blocks), rows)
    const resolvedBlocks = useMemo(
        () => (unit && graph ? resolveDiagnosisTargets(blocks, config, graph, unit) : blocks),
        [blocks, unit, config, graph],
    )
    const resolvedParameters = useMemo(
        () =>
            unit && catalog
                ? resolveParameterTargets(parameters, config, catalog, unit)
                : parameters,
        [parameters, unit, config, catalog],
    )
    const [selection, setSelection] = useState<{
        target: SchemeTarget
        label: string
        number?: number
        all: boolean
        blocks: Diagnosis['blocks']
        parameters: Diagnosis['parameters']
        uid: number
    } | null>(null)
    const selected =
        selection?.uid === uid && selection.blocks === blocks && selection.parameters === parameters
            ? selection
            : null
    const selectedParameters = selected ? parametersForSelection(resolvedParameters, selected) : []
    return {
        blocks: resolvedBlocks,
        selected,
        selectedParameters,
        pending,
        error,
        parameterNotice:
            !selected || selected.all
                ? undefined
                : parametersPending
                  ? 'Загрузка связей диагностических параметров…'
                  : parametersUnavailable
                    ? 'Не удалось определить параметры выбранной детали.'
                    : resolvedParameters.some((p) => p.targetUnresolved ?? !p.schemeTarget)
                      ? 'Показаны параметры с определённой связью с этой деталью. Для части параметров связь не установлена.'
                      : undefined,
        select: (target: SchemeTarget, label: string, all = false, number?: number) =>
            setSelection({target, label, all, number, blocks, parameters, uid}),
        close: () => setSelection(null),
        retry,
    }
}
