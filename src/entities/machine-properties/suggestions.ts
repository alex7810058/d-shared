import {z} from 'zod'

export type StandardIdentity = {
    sourceId: string
    machineName?: string | null
    machineUnitId?: string | null
}

const row = z.object({
    id: z.union([z.number(), z.string()]),
    name: z.string(),
    unitid: z.string().nullish(),
    deleted_at: z.nullish(z.string()),
})

/** Исключает открытую запись, временные коды и повторы из подсказок выбранного дерева. */
export function machineSuggestions(
    units: readonly unknown[],
    recordId?: number,
    standards?: StandardIdentity[],
) {
    const names = new Set<string>()
    const codes = new Set<string>()
    function add(id: string, name?: string | null, code?: string | null) {
        if (id === String(recordId)) return
        if (name?.trim()) names.add(name)
        if (code?.trim() && !/^\?+$/.test(code)) codes.add(code)
    }
    if (standards) {
        for (const item of standards) add(item.sourceId, item.machineName, item.machineUnitId)
    } else {
        for (const value of units) {
            const item = row.safeParse(value)
            if (item.success && !item.data.deleted_at)
                add(String(item.data.id), item.data.name, item.data.unitid)
        }
    }
    return {names: [...names], codes: [...codes]}
}
