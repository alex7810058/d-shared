import {replaceEqualDeep} from '@tanstack/react-query'
import {Plus, Trash2} from 'lucide-react'
import {toast} from 'sonner'

import {referenceDefectError, type CatalogCategory} from '@/entities/catalog'
import {Button} from '@/shared/ui/button'

import {useDefectLifecycle, type CardQuery} from '../hooks/useDefectLifecycle'
import {useDefectRuleEditor} from '../hooks/useDefectRuleEditor'
import {defectRecord} from '../model/defect-preview'
import {associationsSchema, normalizeRuleAssociations} from '../model/defect-rule'
import {defectTargets} from '../model/defect-targets'
import {singleDefect} from '../utils/utils'
import {CreateDefectDialog} from './CreateDefectDialog'
import {RuleRemovalDialog} from './RuleRemovalDialog'

function RemoveGroup({
    card,
    index,
    blocked,
    onRemoved,
}: {
    card: CardQuery
    index: number
    blocked: boolean
    onRemoved: (id: number) => void
}) {
    const binding = singleDefect(card.data)
    const editor = useDefectRuleEditor(
        binding?.catalogItemId ?? 0,
        binding?.sourceId ?? 0,
        binding?.expectedSemanticSha256,
        {
            onSuccess: ({refreshFailed}) => {
                if (refreshFailed)
                    toast.warning('Группа удалена, но не удалось уведомить сервер расчёта.')
            },
            onError: (error) => {
                toast.error(referenceDefectError(error))
            },
        },
    )
    const groups = associationsSchema.safeParse(card.data?.rules[0]?.associations).data
    function remove() {
        if (!groups?.[index] || !editor.sha || !binding) return
        const associations = normalizeRuleAssociations(groups.filter((_, i) => i !== index))
        editor.update.mutate(
            {expectedSha: editor.sha, changes: {associations}},
            {onSuccess: () => onRemoved(binding.catalogItemId)},
        )
    }
    const disabled =
        blocked ||
        card.isError ||
        card.isFetching ||
        !groups?.[index] ||
        !editor.scope.includes('associations') ||
        editor.update.isPending
    return (
        <RuleRemovalDialog
            key={editor.sha}
            title={`Удалить группу ${index + 1}?`}
            description="Группа и все её параметры будут удалены из правила сразу. Само правило останется в справочнике."
            blocked={disabled}
            onConfirm={remove}
        >
            <Button
                size="icon-xs"
                className="rounded p-0 [&_svg]:size-5!"
                variant="ghost"
                aria-label="Удалить группу"
                title="Удалить группу"
                disabled={disabled}
            >
                <Trash2 />
            </Button>
        </RuleRemovalDialog>
    )
}

export function DefectToolbar({
    categories,
    alternative,
    card,
    selected,
    selectedGroupDetails,
    groupIndex,
    onCreated,
    onDeleted,
    onSelect,
}: {
    categories: CatalogCategory[]
    alternative: boolean
    card: CardQuery
    selected: boolean
    selectedGroupDetails?: unknown
    groupIndex?: number
    onCreated: (id: number) => void
    onDeleted: () => void
    onSelect: (id: number) => void
}) {
    const lifecycle = useDefectLifecycle(card, onCreated, onDeleted)
    const original = defectRecord(selectedGroupDetails).associations
    const current = defectRecord(card.data?.catalogCard.details).associations
    const sameGroups = Array.isArray(original) && replaceEqualDeep(original, current) === original
    const targets = defectTargets(categories, lifecycle.flags?.createTargetCategoryPaths ?? {})
    return (
        <div
            aria-label="Действия с диагностическими состояниями"
            className="flex flex-wrap gap-2 pb-2"
        >
            <Button
                size="icon-xs"
                className="rounded p-0 [&_svg]:size-5!"
                variant="ghost"
                aria-label="Создать ДС"
                title="Создать ДС"
                disabled={!lifecycle.flags?.canCreate || !targets.length || lifecycle.pending}
                onClick={() => lifecycle.setCreating(true)}
            >
                <Plus />
            </Button>
            {groupIndex === undefined ? (
                <Button
                    size="icon-xs"
                    className="rounded p-0 [&_svg]:size-5!"
                    variant="ghost"
                    aria-label="Удалить ДС"
                    title="Удалить ДС"
                    disabled={!selected || !lifecycle.canRemove}
                    onClick={lifecycle.remove}
                >
                    <Trash2 />
                </Button>
            ) : (
                <RemoveGroup
                    key={groupIndex}
                    card={card}
                    index={groupIndex}
                    blocked={!selected || !sameGroups || lifecycle.pending}
                    onRemoved={onSelect}
                />
            )}
            {lifecycle.creating && (
                <CreateDefectDialog
                    targets={targets}
                    alternative={alternative}
                    pending={lifecycle.pending}
                    close={() => lifecycle.setCreating(false)}
                    save={lifecycle.create}
                />
            )}
        </div>
    )
}
