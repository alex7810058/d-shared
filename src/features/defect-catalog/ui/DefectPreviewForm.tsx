import type {ReactNode} from 'react'

import type {CatalogItem} from '@/entities/catalog'
import {ScrollArea} from '@/shared/ui/scroll-area'

import {defectRecord, initialDefectFields} from '../model/defect-preview'
import {previewRepairWorks} from '../utils/utils'
import {AssignmentTable} from './RepairAssignments'

export function DefectPreviewForm({
    inCatalogs,
    item,
    rule,
    parameters,
    repairWorks = [],
    groupIndex,
    section,
    repairAction,
}: {
    inCatalogs?: boolean
    item: CatalogItem
    rule?: Record<string, unknown>
    parameters: CatalogItem[]
    repairWorks?: CatalogItem[]
    groupIndex?: number
    section?: 'parameters' | 'repairs'
    repairAction?: ReactNode
}) {
    const {associations, works: savedWorks} = initialDefectFields(item, rule)
    const workCodes = rule?.repairJobIds ?? defectRecord(item.details).repairJobIds
    const works = previewRepairWorks(
        workCodes,
        savedWorks,
        repairWorks,
        Array.isArray(rule?.repairJobIds),
    )
    const groups =
        groupIndex === undefined
            ? associations
            : associations.filter((_, index) => index === groupIndex)
    const zeroBased =
        Boolean(rule) ||
        typeof defectRecord(item.details).frontendEditedGraphSemanticSha256 === 'string'
    const position = (index: number | null) => (index === null ? '—' : index + (zeroBased ? 1 : 0))
    return (
        <div className="max-w-216 space-y-6">
            {section !== 'repairs' && (
                <section className="space-y-2 sm:pl-8">
                    <h4 className="text-lg font-semibold">Диагностические параметры</h4>
                    {!associations.length && (
                        <p className="text-muted-foreground text-sm">
                            Нет выбранных диагностических параметров
                        </p>
                    )}
                    <div className="space-y-2">
                        {groups.map((group, index) => (
                            <div key={index} className="rounded border border-gray-200 p-4">
                                <p className="mb-3 text-sm">
                                    <span className="font-medium">Отношение: </span>
                                    {group.relation === 'and' || group.relationCode === 0
                                        ? 'И'
                                        : group.relation === 'or' || group.relationCode === 1
                                          ? 'ИЛИ'
                                          : group.relationCode === 2
                                            ? 'Исключающее ИЛИ'
                                            : 'Не задано'}
                                </p>
                                <ScrollArea orientation="horizontal" contentClassName="pb-3">
                                    <table className="w-full text-left text-sm">
                                        <thead>
                                            <tr className="border-b">
                                                <th className="py-1">Параметр</th>
                                                <th className="px-2 py-1">Опора</th>
                                                <th className="px-2 py-1">Элемент</th>
                                                <th className="px-2 py-1">Not</th>
                                                <th className="px-2 py-1">Активен</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {group.locators.map((locator, locatorIndex) => (
                                                <tr
                                                    key={locatorIndex}
                                                    className="hover:bg-accent-10 border-b border-gray-100 last:border-0"
                                                >
                                                    <td className="py-2">
                                                        {locator.referenceParameterName ||
                                                            (parameters.find(
                                                                (p) =>
                                                                    p.ciid ===
                                                                    locator.referenceParameterCiid,
                                                            )?.name ??
                                                                locator.referenceParameterCiid)}
                                                    </td>
                                                    <td className="px-2 py-2">
                                                        {position(locator.logicalFulcrumIndex)}
                                                    </td>
                                                    <td className="px-2 py-2">
                                                        {position(locator.targetIndex)}
                                                    </td>
                                                    <td className="px-2 py-2">
                                                        {locator.negated ? 'Да' : 'Нет'}
                                                    </td>
                                                    <td className="px-2 py-2">
                                                        {locator.enabled ? 'Да' : 'Нет'}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </ScrollArea>
                            </div>
                        ))}
                    </div>
                </section>
            )}
            {groupIndex === undefined && section !== 'parameters' && (
                <section className="space-y-2 sm:pl-8">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h4 className="text-lg font-semibold">Ремонтные работы</h4>
                        {repairAction}
                    </div>
                    {!works.length && (
                        <p className="text-muted-foreground text-sm">
                            Нет выбранных ремонтных работ
                        </p>
                    )}
                    {inCatalogs && works.length > 0 ? (
                        <AssignmentTable
                            rows={works.map((work) => ({code: work.code, name: work.title}))}
                        />
                    ) : (
                        works.map((work, index) => (
                            <p
                                key={`${work.id}-${index}`}
                                className="rounded border border-gray-200 px-3 py-2 text-sm"
                            >
                                {work.name}
                            </p>
                        ))
                    )}
                </section>
            )}
        </div>
    )
}
