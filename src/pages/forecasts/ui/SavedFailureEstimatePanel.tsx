import {format} from 'date-fns'

import type {SavedFailureEstimate} from '../model/archive'

const thresholdFormat = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 3})
const statusText = {
    absent: 'Сохранённый прогноз отсутствует',
    unavailable: 'Сохранённый прогноз недоступен',
    alreadyFailed: 'Отказ уже зафиксирован',
}

export function SavedFailureEstimatePanel({estimate}: {estimate: SavedFailureEstimate}) {
    return (
        <section
            aria-labelledby="saved-failure-estimate-heading"
            className="shadow-panel max-w-148.5 space-y-2 rounded bg-white px-4 py-2"
        >
            <h3 id="saved-failure-estimate-heading" className="text-gray-70 text-xs">
                Сохранённый прогноз отказа
            </h3>
            {estimate.status === 'predicted' ? (
                <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                    <div className="min-w-0">
                        <dt className="text-gray-70 text-xs">
                            {estimate.source === 'DS' ? 'Дефект' : 'Диагностический параметр'}
                        </dt>
                        <dd className="wrap-anywhere">{estimate.name}</dd>
                    </div>
                    <div>
                        <dt className="text-gray-70 text-xs">Прогнозируемая дата отказа</dt>
                        <dd className="tabular-nums">
                            {estimate.date && (
                                <time dateTime={estimate.date}>
                                    {format(new Date(estimate.date), 'dd.MM.yyyy HH:mm:ss')}
                                </time>
                            )}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-gray-70 text-xs">
                            {estimate.source === 'DS' ? 'Порог силы' : 'Пороговое значение'}
                        </dt>
                        <dd className="tabular-nums">
                            {estimate.threshold === null
                                ? null
                                : thresholdFormat.format(estimate.threshold)}
                        </dd>
                    </div>
                </dl>
            ) : (
                <p className="text-sm">{statusText[estimate.status]}</p>
            )}
        </section>
    )
}
