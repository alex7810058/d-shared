import {useMutation, useQueryClient, type QueryFilters} from '@tanstack/react-query'
import {toast} from 'sonner'

import type {CatalogCategory, CatalogItem} from '@/entities/catalog'
import {useSessionStore} from '@/entities/session'
import {ApiResponseError, queryKeys} from '@/shared/api'

import {repairWorkRepository} from '../api/repair-work-repository'
import {
    repairWorkCode,
    repairWorkText,
    repairWorkSavedName,
    type RepairWorkDraft,
    type RepairWorkEntry,
} from '../model/repair-work'
import {mergeSavedRepairWork} from '../utils/utils'
import {useRepairWorkCapabilities} from './useRepairWorkCapabilities'

type RepairWorkSave =
    | {item: CatalogItem; remove: true; works: CatalogItem[]; branch: boolean}
    | {item: CatalogItem; name: string}
    | {item: CatalogItem; code: string; name: string}
    | {root: CatalogCategory; code: string; name: string}

function repairItemLists(catalogId: number) {
    return {
        queryKey: queryKeys.catalogs.itemLists,
        predicate: ({queryKey}) => {
            const ids = queryKey.at(-1)
            return Array.isArray(ids) && ids.includes(catalogId)
        },
    } satisfies QueryFilters
}

/** Обновляет списки работ после подтверждения операции сервером. */
export function useRepairWorkMutation(onSaved?: (item: CatalogItem) => void) {
    const queryClient = useQueryClient()
    async function refreshRepairLists(catalogId: number) {
        await queryClient.invalidateQueries(repairItemLists(catalogId))
    }
    return useMutation({
        mutationKey: queryKeys.catalogs.saveRepairWork,
        mutationFn: async (draft: RepairWorkSave) => {
            if ('root' in draft)
                return repairWorkRepository.create(draft.root, draft.code, draft.name)
            if ('remove' in draft && draft.branch)
                return repairWorkRepository.removeBranch(draft.item, draft.works)
            const userId = useSessionStore.getState().user?.id ?? null
            const {checkName, checkVersion} = await queryClient.ensureQueryData({
                queryKey: queryKeys.catalogs.repairWorkCapabilities(userId),
                queryFn: repairWorkRepository.capabilities,
                retry: false,
            })
            if ('remove' in draft) return repairWorkRepository.remove(draft.item, checkName)
            if ('code' in draft)
                return repairWorkRepository.saveByCode(
                    draft.item,
                    draft.code,
                    draft.name,
                    checkName,
                )
            return repairWorkRepository.updateName(
                draft.item,
                repairWorkSavedName(draft.item, draft.name),
                checkVersion,
            )
        },
        retry: false,
        onMutate() {
            const userId = useSessionStore.getState().user?.id
            let active = true
            const unsubscribe = useSessionStore.subscribe(({user}) => {
                if (user?.id !== userId) active = false
            })
            return {isActive: () => active, unsubscribe}
        },
        async onSuccess(saved, draft, session) {
            if (!session.isActive()) return
            const repairLists = repairItemLists(saved.catalog_id)
            const loadingLists = queryClient.getQueryCache().findAll({
                ...repairLists,
                fetchStatus: 'fetching',
                predicate: (query) =>
                    repairLists.predicate(query) && query.state.data === undefined,
            })
            // Ответ запроса, начатого до записи, может перезаписать обновлённый кэш.
            await queryClient.cancelQueries({...repairLists, fetchStatus: 'fetching'})
            if (!session.isActive()) return
            const removed =
                'remove' in draft ? new Set(draft.works.map((work) => work.id)) : undefined
            const patch = (items: CatalogItem[] | undefined) =>
                'remove' in draft
                    ? items?.filter(
                          (row) => !removed?.has(row.id) || row.catalog_id !== saved.catalog_id,
                      )
                    : mergeSavedRepairWork(items, saved, !('code' in draft))
            queryClient.setQueriesData<CatalogItem[]>(repairLists, patch)
            for (const {queryKey} of loadingLists) {
                void queryClient.refetchQueries({queryKey, exact: true, type: 'active'})
            }
            onSaved?.(saved)
            if ('remove' in draft) {
                toast.success(
                    draft.works.length > 1
                        ? 'Ремонтные работы удалены'
                        : 'Ремонтная работа удалена',
                )
                if ('refreshFailed' in saved && saved.refreshFailed)
                    toast.warning('Не удалось уведомить сервер расчёта об удалении работ.')
                if (draft.branch) await refreshRepairLists(saved.catalog_id)
            } else if ('root' in draft) toast.success('Ремонтная работа создана')
            else if ('code' in draft) toast.success('Ремонтная работа сохранена')
            else toast.success('Название ремонтной работы сохранено')
        },
        async onError(error, draft, session) {
            const stale = /REPAIR_WORK_STALE|CATALOG_ITEM_STALE/.test(error.message)
            if (!session?.isActive()) return
            if ('remove' in draft) {
                toast.error('Не удалось удалить ремонтную работу', {
                    description:
                        repairWorkErrors[/REPAIR_WORK_[A-Z_]+/.exec(error.message)?.[0] ?? ''] ??
                        'Проверьте связь с сервером и состав справочника.',
                })
            } else
                toast.error('Не удалось сохранить ремонтную работу', {
                    description: stale ? repairWorkErrors.REPAIR_WORK_STALE : error.message,
                })
            if (
                !stale &&
                (error instanceof ApiResponseError || (!('code' in draft) && !('remove' in draft)))
            )
                return
            // Запись могла пройти до потери ответа. Обновляем кэш для проверки кода.
            await refreshRepairLists(
                'root' in draft ? draft.root.catalog_id : draft.item.catalog_id,
            )
        },
        onSettled(_saved, _error, _draft, session) {
            session?.unsubscribe()
        },
    })
}

const repairWorkErrors: Record<string, string> = {
    REPAIR_WORK_INVALID_REQUEST: 'Проверьте код и состав ветки ремонтных работ.',
    REPAIR_WORK_AUTHENTICATED_OPERATOR_REQUIRED: 'Войдите в систему заново.',
    REPAIR_WORK_HAS_CHILDREN: 'У работы есть дочерние работы.',
    REPAIR_WORK_REFERENCED: 'Одна из выбранных работ используется в дефектах.',
    REPAIR_WORK_STALE: 'Состав или свойства работ изменились. Проверьте ветку ещё раз.',
    REPAIR_WORK_UNVERIFIED: 'Сервер не смог проверить связи работы.',
}

/** Сохраняет ремонтную работу и обновляет общий справочник. */
export function useRepairWorkEditor(entry: RepairWorkEntry, onSaved?: (item: CatalogItem) => void) {
    const canEditCode =
        useRepairWorkCapabilities(
            'item' in entry && repairWorkCode.safeParse(entry.item.ciid).success,
        )?.editCode === true
    const save = useRepairWorkMutation(onSaved)

    function submit(draft: RepairWorkDraft) {
        const code = draft.code
        const name = repairWorkText(draft)
        if (save.isPending) return
        if ('item' in entry) {
            if (canEditCode) save.mutate({item: entry.item, code, name})
            else if (code === (entry.item.ciid ?? '').trim()) save.mutate({item: entry.item, name})
            else toast.warning('Сервер не поддерживает сохранение работы по новому коду')
            return
        }
        save.mutate({root: entry.root, code, name})
    }

    return {canEditCode, pending: save.isPending, submit}
}
