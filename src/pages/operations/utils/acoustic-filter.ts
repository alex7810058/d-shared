import type {OperationsSpectraEntry} from '../model/canonical-acoustics'

export function acousticFilter(entry: OperationsSpectraEntry): string | undefined {
    if (entry.acsType === 1) return entry.acsMode === 2 ? 'envelope' : 'spectrum'
    if (entry.acsType === 2) return 'signal'
    if (entry.acsType === 3) return 'scalar'
    return undefined
}

export function fulcrumNumbers(items: {id: string; number?: unknown}[]): number[] {
    const numbers = items.map((item) => Number(item.number ?? item.id.replace(/^f/, '')))
    return [
        ...new Set(numbers.filter((number) => Number.isSafeInteger(number) && number > 0)),
    ].sort((a, b) => a - b)
}
