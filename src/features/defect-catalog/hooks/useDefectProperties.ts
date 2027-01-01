import {useQueryClient} from '@tanstack/react-query'
import {toast} from 'sonner'

import type {CatalogItem, CatalogCategory} from '@/entities/catalog'
import {queryKeys} from '@/shared/api'

import type {DefectProperties, DefectPropertyDraft} from '../model/defect-properties'
import {defectTargets} from '../model/defect-targets'
import {defectRuleError} from '../utils/utils'
import type {CardQuery} from './useDefectLifecycle'
import type {useDefectRuleEditor} from './useDefectRuleEditor'

/** Ограничивает выбор текущим набором ДС и сохраняет цель с версией открытого правила. */
export function useDefectProperties(
    editor: ReturnType<typeof useDefectRuleEditor>,
    item: CatalogItem,
    rule: Record<string, unknown>,
    categories?: CatalogCategory[],
) {
    const client = useQueryClient()
    const targets =
        editor.paths && categories
            ? defectTargets(
                  categories.filter((row) => row.catalog_id === item.catalog_id && !row.deleted_at),
                  editor.paths,
              )
            : []
    const properties =
        typeof rule.name === 'string' &&
        typeof rule.targetNumber === 'number' &&
        typeof rule.targetClassId === 'number' &&
        targets.some(
            (t) => t.targetClassId === rule.targetClassId && t.categoryId === item.parent_id,
        )
            ? {
                  values: {
                      name: rule.name,
                      targetClassId: rule.targetClassId,
                      targetNumber: rule.targetNumber + 1,
                  },
                  targets,
              }
            : undefined

    async function saveProperties(
        values: DefectProperties,
        draft: {sha: string; properties?: DefectPropertyDraft},
        close: () => void,
    ) {
        const target = targets.find((t) => t.targetClassId === values.targetClassId)
        if (
            !target ||
            !draft.properties?.targets.some(
                (t) =>
                    t.categoryId === target.categoryId && t.targetClassId === target.targetClassId,
            )
        ) {
            toast.warning('Категории изменились. Откройте редактор повторно.')
            return
        }
        try {
            const result = await editor.edit.mutateAsync({
                ...values,
                categoryId: target.categoryId,
                targetNumber: values.targetNumber - 1,
                expectedSemanticSha256: draft.sha,
            })
            const snapshot = client.getQueryState<CardQuery['data']>(
                queryKeys.catalogs.referenceDefectCardRules(item.id),
            )
            if (
                snapshot?.status !== 'success' ||
                snapshot.data?.graphSemanticSha256 !== result.semanticSha256 ||
                snapshot.data?.linkOrigin !== 'legacy-single' ||
                snapshot.data.sourceIds[0] !== rule.sourceId
            )
                toast.warning(
                    'Сервер подтвердил запись, но не удалось обновить карточку. Откройте справочник заново.',
                )
            else if (result.changed) toast.success('Состояние сохранено')
            if (result.refreshFailed)
                toast.warning('Изменение сохранено, но не удалось уведомить сервер расчёта.')
            close()
        } catch (error) {
            toast.error('Не удалось сохранить состояние', {
                description: defectRuleError(error),
            })
        }
    }
    return {properties, saveProperties}
}
