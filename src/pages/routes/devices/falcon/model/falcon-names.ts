const directionLetter = {Vert: 'в', Horz: 'г', Axial: 'о'}
const scalarName = {Bearing: 'СкDEF', Rms: 'СкVibr', Temp: 'СкTemp'}

/** Формирует стандартное имя по типу, режиму и частотам функции Falcon. */
export function falconStandardName(config: Record<string, unknown>): string | null {
    const {inputKind, mode, upperFreq, filterFreq} = config
    if (inputKind === 'Scalar') {
        if (mode === 'Bearing' || mode === 'Rms' || mode === 'Temp') return scalarName[mode]
        return null
    }
    if (inputKind !== 'Signal' && inputKind !== 'Spectrum') return null
    if (typeof upperFreq !== 'number' || !Number.isFinite(upperFreq)) return null
    const prefix = inputKind === 'Signal' ? 'Си' : 'Сп'
    if (mode === 'Ordinary') return `${prefix}${upperFreq}п`
    if (mode === 'Rounded' && typeof filterFreq === 'number' && Number.isFinite(filterFreq))
        return `${prefix}${upperFreq}о${filterFreq.toFixed(1)}`
    return null
}

/** Убирает суффикс вида маршрута из идентификатора агрегата. */
export function falconAggregateIdentity(unitId: string): string {
    const delimiter = unitId.indexOf('%%')
    return delimiter < 0 ? unitId : unitId.slice(0, delimiter).trim()
}

/** Формирует короткое имя анализатора по правилам Legacy для Falcon. */
export function falconAnalyzerName(
    {fulcrumNo, direction}: {fulcrumNo: number; direction: keyof typeof directionLetter},
    unitId: string | undefined,
): string | null {
    const identity = unitId === undefined ? '' : falconAggregateIdentity(unitId)
    if (fulcrumNo <= 0 || !identity.trim()) return null
    const point = String(fulcrumNo).padStart(2, '0') + directionLetter[direction]
    return (point + identity).padEnd(8, '_')
}

/** Восстанавливает короткое имя из полей исторической функции или её служебной строки. */
export function storedFalconAnalyzerName(
    point: Parameters<typeof falconAnalyzerName>[0],
    config: Record<string, unknown>,
): string | null {
    for (const identity of [
        config.legacyAggregateIdentity,
        config.legacyRouteUnitId,
        config.legacyUnitId,
    ]) {
        if (typeof identity !== 'string') continue
        const name = falconAnalyzerName(point, identity)
        if (name) return name
    }
    if (typeof config.legacyComment !== 'string') return null
    const match = /^([^;|]+) (?:Сп|Си|Ск)[^\s;|]*;/u.exec(config.legacyComment)
    const prefix = String(point.fulcrumNo).padStart(2, '0') + directionLetter[point.direction]
    return match?.[1]?.startsWith(prefix) ? match[1] : null
}
