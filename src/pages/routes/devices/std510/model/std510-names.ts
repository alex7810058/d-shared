/** Формирует стандартное имя сигнала по правилам CAcsMode::routeName. */
export function std510StandardName(config: Record<string, unknown>): string | null {
    const {mode, upperFreq, filterFreq} = config
    if (typeof upperFreq !== 'number' || !Number.isFinite(upperFreq)) return null
    if (mode === 'Ordinary') return `Си${Math.trunc(upperFreq)}п`
    if (mode === 'Rounded' && typeof filterFreq === 'number' && Number.isFinite(filterFreq))
        return `Си${Math.trunc(upperFreq)}о${filterFreq.toFixed(1)}`
    return null
}
