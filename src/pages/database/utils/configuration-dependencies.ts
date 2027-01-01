function includesReference(value: unknown, id: string): boolean {
    if (typeof value === 'string') return value === id
    if (Array.isArray(value)) return value.some((item) => includesReference(item, id))
    if (value && typeof value === 'object')
        return Object.entries(value).some(
            ([key, item]) => key === id || includesReference(item, id),
        )
    return false
}

/** Возвращает разделы конфигурации, в которых есть ссылки на элемент. */
export function configurationDependencies(unit: Record<string, unknown>, id: string): string[] {
    const fields: [string, string][] = [
        ['blocks', 'блоки'],
        ['shafts', 'валы'],
        ['fulcrums', 'опоры'],
        ['transmissions', 'передачи'],
        ['bearings', 'подшипники'],
        ['supplements', 'довески'],
        ['possible_defects', 'неисправности'],
    ]
    return fields
        .filter(([key]) => {
            const entries = unit[key]
            return (
                Array.isArray(entries) &&
                entries.some((item) => {
                    if (
                        key === 'shafts' &&
                        item &&
                        typeof item === 'object' &&
                        'id' in item &&
                        item.id === id
                    )
                        return false
                    return includesReference(item, id)
                })
            )
        })
        .map(([, label]) => label)
}
