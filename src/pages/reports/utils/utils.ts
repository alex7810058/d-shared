import type {ReportProfile} from '../api/report-catalog'

/** Формат силы одинаков в списке, свойствах и редакторе. */
export const strengthFormat = new Intl.NumberFormat('ru-RU', {
    useGrouping: false,
    maximumSignificantDigits: 21,
})

/** Описывает оба порога профиля без привязки к процентам конкретного диагноза. */
export function reportConditions({minPrb, minStrength}: ReportProfile) {
    return `Вероятность от уровня «${minPrb}» и сила от ${strengthFormat.format(minStrength)}`
}

/** Копирует условия, оформление и состав блоков. Суффикс остаётся видимым даже у длинных имён. */
export function templateDefaults(source: ReportProfile | undefined, items: ReportProfile[]) {
    let name = ''
    if (source) {
        const names = new Set(items.map((item) => item.name.toLowerCase()))
        let suffix = 1
        do {
            const tail = suffix === 1 ? ' (копия)' : ` (копия ${suffix})`
            name =
                source.name
                    .slice(0, 120 - tail.length)
                    .replace(/[\uD800-\uDBFF]$/u, '')
                    .trimEnd() + tail
            suffix++
        } while (names.has(name.toLowerCase()))
    }
    return {
        name,
        minPrb: source?.minPrb ?? 'малая',
        minStrength: strengthFormat.format(source?.minStrength ?? 1),
        appearance: source?.appearance ?? {
            header: '',
            footer: '',
            logoSide: 'left' as const,
            logoSize: 'small' as const,
            repeatHeader: true,
            pageNumbers: false,
        },
        blocks: {
            scheme: true,
            vibration: true,
            recommendations: true,
            forecast: true,
            ...source?.blocks,
        },
    }
}
