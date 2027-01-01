import {formatMeasurementDate} from '@/features/measurement-selection'

import type {Diagnosis} from '../model/diagnosis'
import {
    alignVibrationRuns,
    vibrationBarHeight,
    vibrationFulcrumNumbers,
} from '../utils/fulcrum-vibration'

export function FulcrumVibrationValues({
    runs: history,
    fulcrums,
    maximums,
}: {
    runs: Pick<Diagnosis, 'date' | 'vibrations' | 'fulcrums'>[]
    fulcrums: number[]
    maximums?: Record<number, number>
}) {
    const runs = alignVibrationRuns(history)
    const numbers = vibrationFulcrumNumbers(runs, fulcrums)
    const colors = ['bg-[#0053a6]', 'bg-[#719bc3]', 'bg-[#b6cde3]']
    const missingMaximums = maximums ? numbers.filter((number) => !maximums[number]) : []
    return (
        <section
            aria-label="Виброскорость по опорам"
            className="fulcrum-vibration shadow-panel @container rounded-[4px] bg-white p-4"
        >
            <ol aria-label="Даты измерений" className="mb-3 flex flex-wrap gap-x-3 gap-y-1">
                {runs.map((run, index) => (
                    <li
                        key={`${run.date}-${index}`}
                        className="text-muted-foreground flex items-center gap-1 text-sm"
                    >
                        <span
                            aria-hidden="true"
                            className={`size-2 shrink-0 rounded-full ${colors[index]}`}
                        />
                        {formatMeasurementDate(run.date)}
                    </li>
                ))}
            </ol>
            {numbers.length ? (
                <div
                    data-fulcrums-grid
                    className="grid grid-cols-4 gap-x-[clamp(8px,2.67cqw,16px)] gap-y-[16px]"
                >
                    {numbers.map((number) => (
                        <div key={number} className="min-w-0">
                            <div className="text-muted-foreground mb-1 text-sm">Опора {number}</div>
                            <div
                                className="mb-1 grid grid-cols-3 gap-0.5"
                                aria-label={`Диаграммы опоры ${number}`}
                            >
                                {(['В', 'Г', 'О'] as const).map((direction) => (
                                    <div
                                        key={direction}
                                        className="flex h-10 items-end overflow-hidden rounded-xs border border-gray-200 bg-gray-50"
                                    >
                                        {runs.map((run, index) => {
                                            const value =
                                                run.vibrations
                                                    ?.filter(
                                                        (v) =>
                                                            v.fulcrumNumber === number &&
                                                            v.direction === direction,
                                                    )
                                                    .at(-1)?.value ?? null
                                            const height = vibrationBarHeight(
                                                value,
                                                maximums?.[number] ?? null,
                                            )
                                            return (
                                                <div
                                                    key={`${run.date}-${index}`}
                                                    className="flex h-full min-w-0 flex-1 items-end"
                                                >
                                                    {height !== null && (
                                                        <div
                                                            aria-hidden="true"
                                                            data-testid={`Столбик: опора ${number}, ${direction}, ${run.date}`}
                                                            title={`${value} мм/с; предел ${maximums?.[number]} мм/с`}
                                                            className={`w-full ${colors[index]}`}
                                                            style={{height: `${height}%`}}
                                                        />
                                                    )}
                                                </div>
                                            )
                                        })}
                                    </div>
                                ))}
                            </div>
                            {runs.map((run, index) => (
                                <div
                                    key={`${run.date}-${index}`}
                                    className="grid grid-cols-3 pl-1.5 text-center font-['JetBrains_Mono',Consolas,monospace] text-[clamp(8px,2.5cqw,14px)] leading-5 font-medium"
                                >
                                    {(['В', 'Г', 'О'] as const).map((direction) => {
                                        const matches =
                                            run.vibrations?.filter(
                                                (v) =>
                                                    v.fulcrumNumber === number &&
                                                    v.direction === direction,
                                            ) ?? []
                                        const value = matches.at(-1)?.value
                                        return (
                                            <span
                                                key={direction}
                                                className="relative min-w-0 tabular-nums"
                                                aria-label={`Опора ${number}, ${direction}, ${run.date}: ${value == null ? 'нет данных' : value.toFixed(2)}`}
                                            >
                                                {direction === 'В' && (
                                                    <span
                                                        aria-hidden="true"
                                                        className={`absolute top-1/2 -left-1.5 size-1.5 -translate-y-1/2 rounded-full ${colors[index]}`}
                                                    />
                                                )}
                                                {value == null ? '—' : value.toFixed(2)}
                                            </span>
                                        )
                                    })}
                                </div>
                            ))}
                            <div className="mt-1 grid grid-cols-3 gap-0.5 text-center text-base text-gray-600">
                                {['В', 'Г', 'О'].map((direction) => (
                                    <span
                                        key={direction}
                                        className="rounded-xs border border-gray-200 bg-gray-100"
                                    >
                                        {direction}
                                    </span>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <p className="text-muted-foreground text-sm">Опоры не найдены</p>
            )}
            {!!missingMaximums.length && (
                <p className="text-muted-foreground mt-2 text-xs">
                    Нет предела для опор: {missingMaximums.join(', ')}. Значения показаны без
                    столбиков.
                </p>
            )}
        </section>
    )
}
