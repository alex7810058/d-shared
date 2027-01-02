import {formatMeasurementDate} from '@/features/measurement-selection'

import type {CanonicalAcousticPeriod} from '../model/canonical-acoustics'

const acousticDateFormatter = new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'medium',
    timeZone: 'UTC',
})

export function describeOperationsPeriod(period: CanonicalAcousticPeriod): string {
    const time = formatMeasurementDate(period.ts, acousticDateFormatter)
    return period.objectId === null ? time : `${time} · Объект ${period.objectId}`
}
