import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query'
import {useState} from 'react'
import {toast} from 'sonner'

import type {CatalogItem} from '@/entities/catalog'
import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import {diagnosticParameterRepository} from '../api/diagnostic-parameter-repository'
import {type ParameterDraft, type ParameterEdit} from '../model/diagnostic-parameter-draft'
import {
    isEditableParameter,
    parameterSaveDetails,
    validateParameterDraft,
} from '../model/diagnostic-parameter-save'
import {detailRecord, detailText} from '../utils/utils'

/** Связывает форму ДП с возможностями API и обновляет общий кэш справочников. */
export function useDiagnosticParameterEditor(enabled: boolean, onSaved: (id: string) => void) {
    const userId = useSessionStore((state) => state.user?.id ?? null)
    const queryClient = useQueryClient()
    const [editor, setEditor] = useState<{entry: ParameterEdit; revision: number} | null>(null)
    const {data: cachedCapabilities} = useQuery({
        queryKey: queryKeys.catalogs.diagnosticParameterCapabilities(userId),
        queryFn: diagnosticParameterRepository.capabilities,
        enabled,
        retry: false,
    })
    const capabilities = enabled ? cachedCapabilities : undefined
    const save = useMutation({
        mutationKey: queryKeys.catalogs.saveDiagnosticParameter,
        mutationFn: diagnosticParameterRepository.save,
        retry: false,
        async onError(error, request) {
            toast.error('Не удалось сохранить параметр', {description: error.message})
            if (
                request.expectedDetails !== undefined &&
                error.message.includes('ДП изменён или удалён')
            ) {
                // Обновляем просмотр. До отмены редактор сравнивает с исходной версией ДП.
                await queryClient.invalidateQueries({queryKey: queryKeys.catalogs.itemLists})
            }
        },
        async onSuccess({refreshFailed}, request) {
            const previous = detailRecord(request.expectedDetails)
            const renamed =
                request.expectedDetails !== undefined &&
                request.details.name !== (previous.sourceName ?? previous.name)
            await Promise.all([
                queryClient.invalidateQueries({queryKey: queryKeys.catalogs.itemLists}),
                queryClient.invalidateQueries({queryKey: queryKeys.catalogs.referenceDefectCards}),
                ...(renamed
                    ? [
                          queryKeys.home.diagnosisHistoryRoot,
                          queryKeys.home.diagnosisRunsRoot,
                          queryKeys.home.trendHistoryRoot,
                          queryKeys.home.latestDiagnosisRoot,
                      ].map((queryKey) => queryClient.invalidateQueries({queryKey}))
                    : []),
            ])
            toast.success('Диагностический параметр сохранён')
            if (refreshFailed)
                toast.warning(
                    'Не удалось уведомить сервер расчёта. Он может использовать прежние параметры.',
                )
        },
    })
    const canEdit = (item: CatalogItem) =>
        capabilities?.update === true &&
        isEditableParameter(item, capabilities.prefix, capabilities.catalogEdit)

    function open(entry: ParameterEdit) {
        if (save.isPending) return
        if (entry.mode === 'edit' ? !canEdit(entry.item) : !capabilities?.create) return
        if (entry.mode === 'copy' && detailText(detailRecord(entry.item.details).techManualValue))
            toast.warning('Ручное значение технологического параметра задаётся при расчёте.')
        setEditor((previous) => ({entry, revision: (previous?.revision ?? 0) + 1}))
    }

    function close() {
        if (!save.isPending) setEditor(null)
    }

    function submit(draft: ParameterDraft, originalScheme: string) {
        if (!editor || save.isPending) return
        const {entry} = editor
        const updating = entry.mode === 'edit'
        if (updating ? !canEdit(entry.item) : !capabilities?.create) return
        const error = validateParameterDraft(draft, entry)
        if (error) {
            toast.warning(error)
            return
        }
        save.mutate(
            {
                itemId: updating ? entry.item.id : null,
                expectedCiid: updating ? entry.item.ciid : null,
                ...(updating && capabilities?.catalogEdit
                    ? {expectedDetails: entry.item.details}
                    : {}),
                details: parameterSaveDetails(draft, entry, originalScheme),
            },
            {
                onSuccess({id}) {
                    setEditor(null)
                    onSaved(String(id))
                },
            },
        )
    }
    return {
        editor,
        canCreate: capabilities?.create === true,
        canEdit,
        canRename: capabilities?.catalogEdit === true,
        pending: save.isPending,
        open,
        close,
        submit,
    }
}
