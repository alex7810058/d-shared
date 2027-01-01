import {diagnosticTargetNames, type CatalogItem} from '@/entities/catalog'

/** Возвращает название цели по коду справочного правила. */
export function defectTargetName(classId: unknown): string | undefined {
    if (typeof classId !== 'number' && typeof classId !== 'string') return undefined
    return diagnosticTargetNames.get(String(classId)) ?? String(classId)
}

export type DefectLocator = {
    referenceParameterCiid: string
    referenceParameterName: string
    logicalFulcrumIndex: number | null
    targetIndex: number | null
    negated: boolean
    enabled: boolean
}
export type DefectAssociation = {
    relation: string
    relationCode: number | null
    locators: DefectLocator[]
}
export type DefectPreviewFields = {
    associations: DefectAssociation[]
    works: {id: number | string; name: string}[]
}

/** Читает свойства каталога, включая записи со строковым JSON. */
export function defectRecord(value: unknown): Record<string, unknown> {
    if (typeof value === 'string') {
        try {
            value = JSON.parse(value) as unknown
        } catch {
            return {}
        }
    }
    return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : {}
}
function number(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** Создаёт независимые значения временной формы из проверенных полей справочника. */
export function initialDefectFields(
    item: CatalogItem,
    rule?: Record<string, unknown>,
): DefectPreviewFields {
    const raw = defectRecord(item.details)
    const associations = rule?.associations ?? raw.associations
    const works = (Array.isArray(raw.repairJobsRaw) ? raw.repairJobsRaw : []).flatMap(
        (entry: unknown) => {
            const row = defectRecord(entry)
            return typeof row.name === 'string'
                ? [
                      {
                          id:
                              typeof row.id === 'number' || typeof row.id === 'string'
                                  ? row.id
                                  : row.name,
                          name: row.name,
                      },
                  ]
                : []
        },
    )
    return {
        associations: (Array.isArray(associations) ? associations : []).map((entry: unknown) => {
            const group = defectRecord(entry)
            return {
                relation: typeof group.relation === 'string' ? group.relation : '',
                relationCode: number(group.relationCode),
                locators: (Array.isArray(group.locators) ? group.locators : []).map(
                    (entry: unknown) => {
                        const locator = defectRecord(entry)
                        return {
                            referenceParameterCiid:
                                typeof locator.referenceParameterCiid === 'string'
                                    ? locator.referenceParameterCiid
                                    : '',
                            referenceParameterName:
                                typeof locator.referenceParameterName === 'string'
                                    ? locator.referenceParameterName
                                    : '',
                            logicalFulcrumIndex: number(locator.logicalFulcrumIndex),
                            targetIndex: number(locator.targetNumber ?? locator.targetIndex),
                            enabled: locator.enabled !== false,
                            negated: locator.negated === true,
                        }
                    },
                ),
            }
        }),
        works: Array.isArray(rule?.repairJobIds)
            ? rule.repairJobIds.flatMap((id: unknown) =>
                  typeof id === 'number'
                      ? [{id, name: works.find((work) => work.id === id)?.name ?? String(id)}]
                      : [],
              )
            : works,
    }
}
