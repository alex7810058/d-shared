import type {CatalogItem} from '@/entities/catalog'
import {labelDiagnosisRuns, type Diagnosis, type DiagnosisRun} from '@/entities/diagnosis'
import {repairWorkName} from '@/features/repair-work-editor'

import type {Work} from '../api/orders'
import type {RepairTarget} from '../api/repair-list'

/** Сохраняет выключенные записи только для проверки неоднозначных дат старого API. */
export function orderHistory(history: DiagnosisRun[]) {
    const archive = history.filter((r) => !r.isForecast)
    const runs = labelDiagnosisRuns(
        archive.filter((r) => r.active !== false),
        {duplicateLabel: 'position'},
    )
    return {archive, runs}
}

/** Открывает выбранную запись, при прямом входе в наряд берёт последний включённый диагноз. */
export function findOrderRun(
    runs: DiagnosisRun[],
    archive: DiagnosisRun[],
    choice?: number,
    target?: RepairTarget,
) {
    const id = choice ?? target?.runId
    if (id !== undefined) return runs.find((run) => run.id === id)
    if (!target) return runs[0]
    // В списке старого сервера есть только дата. Не угадываем номер при совпадении дат.
    const time = Date.parse(target.date)
    const byDate = archive.filter((run) => Date.parse(run.date) === time)
    return byDate.length === 1 ? runs.find((run) => run.id === byDate[0]?.id) : undefined
}

/** Оставляет отмеченные работы, которых ещё нет в наряде с таким кодом и названием. */
export function selectedWorks(items: CatalogItem[], marked: ReadonlySet<number>, original: Work[]) {
    return items.flatMap((item) => {
        if (!item.ciid || !marked.has(item.id)) return []
        const code = item.ciid
        const name = repairWorkName(item).trim()
        return !name || original.some((w) => w.code === code && w.name === name)
            ? []
            : [{code, name}]
    })
}

/** Отбирает оценённые активные дефекты и сохраняет название блока для строки наряда. */
export function orderDefects(diagnosis?: Diagnosis) {
    return (
        diagnosis?.blocks.flatMap((b) =>
            b.defects
                .filter((d) => !d.disabled && d.strengthLevel && d.status !== 'no-data')
                .map((d) => ({node: b.name, d})),
        ) ?? []
    )
}
