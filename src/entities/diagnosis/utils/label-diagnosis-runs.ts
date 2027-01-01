import type {DiagnosisRun} from '../model/diagnosis'

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
})

/** Различает записи за одну секунду по номеру расчёта или по порядку в списке. */
export function labelDiagnosisRuns(
    runs: DiagnosisRun[],
    {duplicateLabel = 'id'}: {duplicateLabel?: 'id' | 'position'} = {},
) {
    const counts = new Map<string, number>()
    const items = runs.map((run) => {
        const date = dateFormat.format(new Date(run.date)).replace(',', '')
        const position = (counts.get(date) ?? 0) + 1
        counts.set(date, position)
        return {run, date, position}
    })
    return items.map(({run, date, position}) => {
        const total = counts.get(date) ?? 1
        const duplicate = total > 1
        const suffix = duplicateLabel === 'position' ? `${position} из ${total}` : `№ ${run.id}`
        return {
            ...run,
            dateLabel: date,
            duplicate,
            label:
                (run.isForecast ? 'Прогноз · ' : '') + (duplicate ? `${date} · ${suffix}` : date),
        }
    })
}
