import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'

import {referenceDefectRepository, type ReferenceDefectEdit} from '@/entities/catalog'
import {apiIfaces, apiMethods, diezApi, queryKeys} from '@/shared/api'

import {defectRecord} from '../model/defect-preview'
import {refreshDefectGraph} from './refreshDefectGraph'

export type RuleChanges = {
    disabled?: boolean
    repairJobIds?: string[]
    associations?: unknown[]
}

/** Проверяет возможности сервера и отправляет изменения к версии открытого правила. */
export function useDefectRuleEditor(
    itemId: number,
    sourceId: number,
    graphSha?: string,
    updateFeedback?: {
        onSuccess: (result: {refreshFailed: boolean}) => void
        onError: (error: Error) => void
    },
) {
    const client = useQueryClient()
    const sha = graphSha && /^[a-f0-9]{64}$/i.test(graphSha) ? graphSha : undefined
    const permission = useQuery({
        queryKey: queryKeys.catalogs.referenceDefectEditPermission(itemId, sourceId, sha),
        enabled: sha !== undefined,
        retry: false,
        queryFn: () =>
            diezApi.request(
                {
                    iface: apiIfaces.diaes,
                    method: apiMethods.getReferenceDefect,
                    data: {catalogItemId: itemId, sourceId},
                },
                (value) => {
                    const entry = value as Record<string, unknown> | null
                    const verified =
                        entry?.catalogDetailsVerified === true &&
                        entry.catalogItemId === itemId &&
                        entry.sourceId === sourceId &&
                        entry.semanticSha256 === sha &&
                        entry.writable === true
                    return {verified, parity: entry?.shaParityVerified === true}
                },
            ),
    })
    const writable = !permission.isError && permission.data?.verified === true
    const methods = useQuery({
        queryKey: queryKeys.catalogs.referenceDefectLifecycle,
        queryFn: referenceDefectRepository.capabilities,
        enabled: writable,
        retry: false,
    })
    const capabilities = useQuery({
        queryKey: queryKeys.catalogs.referenceDefectCapabilities,
        enabled: writable,
        retry: false,
        staleTime: 0,
        queryFn: () =>
            diezApi.request(
                {iface: apiIfaces.diaes, method: apiMethods.getReferenceDefectCapabilities},
                (data) =>
                    data as {
                        editSupported?: boolean
                        renameSupported?: boolean
                        updateSupported?: boolean
                        serverWriteEnabled?: boolean
                        updateScope?: string[]
                        typedUserParametersSupported?: boolean
                    } | null,
            ),
    })
    const canEdit =
        writable &&
        permission.data?.parity &&
        !methods.isError &&
        methods.data?.editMethod === true &&
        !capabilities.isError &&
        capabilities.data?.serverWriteEnabled === true &&
        capabilities.data.editSupported === true &&
        capabilities.data.renameSupported === true
    const edit = useMutation({
        mutationKey: queryKeys.catalogs.editReferenceDefect,
        retry: false,
        mutationFn: (data: Omit<ReferenceDefectEdit, 'catalogItemId' | 'sourceId'>) => {
            if (!canEdit || data.expectedSemanticSha256 !== sha)
                throw new Error('Состояние изменилось. Откройте редактор повторно.')
            return referenceDefectRepository.edit({...data, catalogItemId: itemId, sourceId})
        },
        onSettled: () => refreshDefectGraph(client),
    })
    const canUpdate =
        writable &&
        !methods.isError &&
        methods.data?.updateMethod === true &&
        sha !== undefined &&
        !capabilities.isError &&
        capabilities.data?.updateSupported === true &&
        capabilities.data.serverWriteEnabled === true
    const scope =
        canUpdate && Array.isArray(capabilities.data?.updateScope)
            ? capabilities.data.updateScope
            : []
    const update = useMutation({
        mutationKey: queryKeys.catalogs.updateReferenceDefect,
        retry: false,
        onSuccess: updateFeedback?.onSuccess,
        onError: updateFeedback?.onError,
        mutationFn: async ({expectedSha, changes}: {expectedSha: string; changes: RuleChanges}) => {
            if (
                !canUpdate ||
                expectedSha !== sha ||
                Object.keys(changes).some((key) => !scope.includes(key))
            )
                throw new Error('Правило или права изменились. Откройте редактор повторно.')
            return diezApi.request(
                {
                    iface: apiIfaces.diaes,
                    method: apiMethods.updateReferenceDefect,
                    data: {catalogItemId: itemId, expectedSemanticSha256: expectedSha, changes},
                },
                (value) => ({refreshFailed: defectRecord(value).refreshPublished === false}),
            )
        },
        onSettled: () => refreshDefectGraph(client),
    })
    return {
        sha,
        scope,
        edit,
        paths: canEdit ? methods.data?.createTargetCategoryPaths : undefined,
        update,
        typedUserParameters: capabilities.data?.typedUserParametersSupported === true,
    }
}
