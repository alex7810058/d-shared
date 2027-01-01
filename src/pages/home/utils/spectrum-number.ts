/** Форматирует значение маркера с ограничением длины числовой части. */
export function formatSpectrumNumber(value: number) {
    if (!Number.isFinite(value)) return '—'
    if (value === 0) return '0,00'

    const small = Math.abs(value) < 0.01
    const rounded = Number(value.toFixed(small ? 5 : 2))
    if (rounded !== 0) {
        const digits = Math.abs(rounded) < 0.01 ? 5 : 2
        const fixed = new Intl.NumberFormat('ru-RU', {
            minimumFractionDigits: 2,
            maximumFractionDigits: digits,
            useGrouping: false,
        }).format(rounded)
        if (fixed.length <= 10) return fixed
    }

    for (let digits = 4; digits >= 0; digits--) {
        const [mantissa, exponent] = value.toExponential(digits).split('e')
        const compact = `${mantissa!.replace(/\.?0+$/, '').replace('.', ',')}e${Number(exponent)}`
        if (compact.length <= 10) return compact
    }
    return value.toExponential(0).replace('.', ',').replace('e+', 'e')
}
