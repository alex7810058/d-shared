import type {ReactNode} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

import type {CatalogItem, CatalogCategory} from '@/entities/catalog'
import type {useElementCatalog} from '@/features/catalog-tree'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {ScrollPanel} from '@/shared/ui/scroll-area'

import {useDefectProperties} from '../hooks/useDefectProperties'
import type {DefectRepairWorks} from '../hooks/useDefectRepairWorks'
import {useDefectRuleDraft} from '../hooks/useDefectRuleDraft'
import {useDefectRuleEditor} from '../hooks/useDefectRuleEditor'
import {associationsSchema} from '../model/defect-rule'
import {defectRuleError, isDefectRuleConflict} from '../utils/utils'
import {DefectPreviewForm} from './DefectPreviewForm'
import {DefectRuleForm} from './DefectRuleForm'

export function DefectRuleActions({
    inCatalogs,
    categories,
    header,
    description,
    item,
    rule,
    editSha,
    parameterCatalog,
    repairWorks,
}: {
    inCatalogs?: boolean
    categories?: CatalogCategory[]
    header?: ReactNode
    description: ReactNode
    item: CatalogItem
    rule: Record<string, unknown> & {sourceId: number}
    editSha?: string
    parameterCatalog: ReturnType<typeof useElementCatalog>
    repairWorks: DefectRepairWorks
}) {
    const editor = useDefectRuleEditor(item.id, rule.sourceId, editSha)
    const {properties, saveProperties} = useDefectProperties(editor, item, rule, categories)
    const {draft, isOpening, open, close, ruleTrigger, repairsTrigger, fallbackFocus} =
        useDefectRuleDraft(
            editor.sha,
            () => {
                editor.update.reset()
                editor.edit.reset()
            },
            properties,
        )
    const works = z.array(z.string()).safeParse(rule.repairJobIds)
    const associations = associationsSchema.safeParse(rule.associations)
    const editDisabled = editor.scope.includes('disabled') && typeof rule.disabled === 'boolean'
    const editWorks = editor.scope.includes('repairJobIds') && works.success
    const editGroups = editor.scope.includes('associations') && associations.success
    const editRule = editDisabled || editGroups || !!properties
    const blockedReason = isDefectRuleConflict(editor.edit.error ?? editor.update.error)
        ? 'Открыта устаревшая версия правила. Закройте редактор и откройте его заново.'
        : draft &&
            (editor.sha !== draft.sha ||
                (draft.properties && !properties) ||
                !(draft.section === 'rule' ? editRule : editWorks))
          ? 'Правило или права изменились. Откройте редактор повторно.'
          : undefined
    const status = typeof rule.disabled === 'boolean' && (
        <p className="text-sm">
            Состояние правила{' '}
            <span className="font-medium">{rule.disabled ? 'Отключён' : 'Активен'}</span>
        </p>
    )
    const preview = (section: 'parameters' | 'repairs', repairAction?: ReactNode) => (
        <DefectPreviewForm
            inCatalogs={inCatalogs}
            key={section}
            item={item}
            rule={rule}
            parameters={parameterCatalog.items}
            repairWorks={repairWorks.items}
            section={section}
            repairAction={repairAction}
        />
    )
    const rulePreview = (
        <>
            <div className="flex max-w-208 flex-wrap items-center justify-between gap-3 sm:ml-8">
                {status}
                {editRule && (
                    <Button
                        ref={ruleTrigger}
                        type="button"
                        variant="outline"
                        className="in-catalogs:catalog-action-outline"
                        disabled={Boolean(draft)}
                        onClick={() => open('rule')}
                    >
                        Редактировать правило
                    </Button>
                )}
            </div>
            {preview('parameters')}
        </>
    )
    const repairsPreview = preview(
        'repairs',
        editWorks && (
            <Button
                ref={repairsTrigger}
                type="button"
                variant="outline"
                className="in-catalogs:catalog-action-outline"
                onClick={() => open('repairs')}
            >
                Редактировать ремонтные работы
            </Button>
        ),
    )
    // В справочниках форма прокручивается вместе с шапкой карточки.
    // В диалоге рабочей базы форма остаётся на месте выбранной секции.
    const form = draft && (
        <DefectRuleForm
            before={
                header && (
                    <>
                        {!draft.properties && header}
                        {draft.section === 'repairs' && rulePreview}
                    </>
                )
            }
            inCatalogs={inCatalogs}
            section={draft.section}
            defaults={{
                disabled: rule.disabled === true,
                repairJobIds: works.data ?? [],
                associations: associations.data ?? [],
            }}
            parameterCatalog={
                editor.typedUserParameters
                    ? parameterCatalog
                    : {
                          ...parameterCatalog,
                          items: parameterCatalog.items.filter(
                              (item) => !item.ciid?.startsWith('user-dp:'),
                          ),
                      }
            }
            repairWorks={repairWorks}
            editDisabled={editDisabled}
            editGroups={editGroups}
            pending={editor.update.isPending || editor.edit.isPending}
            properties={draft.properties}
            description={description}
            saveProperties={(values) => saveProperties(values, draft, () => close(draft.section))}
            blockedReason={blockedReason}
            status={status}
            parameterPreview={preview('parameters')}
            close={() => close(draft.section)}
            save={async (changes) => {
                try {
                    const {refreshFailed} = await editor.update.mutateAsync({
                        expectedSha: draft.sha,
                        changes,
                    })
                    toast.success(
                        draft.section === 'rule'
                            ? 'Правило сохранено'
                            : 'Ремонтные работы сохранены',
                    )
                    if (refreshFailed)
                        toast.warning(
                            'Не удалось уведомить сервер расчёта. Он может использовать прежнее правило.',
                        )
                    close(draft.section)
                } catch (error) {
                    toast.error(
                        draft.section === 'rule'
                            ? 'Не удалось сохранить правило'
                            : 'Не удалось сохранить ремонтные работы',
                        {
                            description: defectRuleError(error),
                        },
                    )
                }
            }}
        />
    )
    if (isOpening)
        return <DataState tone="loading" title="Открытие редактора…" className="sm:ml-8" />

    if (header && draft) return form
    const content = (
        <>
            {header}
            <div ref={fallbackFocus} tabIndex={-1} className="space-y-4">
                {draft?.section === 'rule' ? form : rulePreview}
                {draft?.section === 'repairs' && form}
                {!draft && repairsPreview}
            </div>
        </>
    )
    return header ? (
        <ScrollPanel className="h-full" contentClassName="space-y-4">
            {content}
        </ScrollPanel>
    ) : (
        content
    )
}
