import type {SpectraEntry} from '../model/spectra'
import {acousticRecordKey} from '../utils/utils'
import {getAcousticPeriods, readAcousticRecords} from './spectra-repository'

type Selection = {
    uid: number
    aggregateName: string
    pointNo: number
    envelope: boolean
    date?: string
    objectId?: string
}

async function* spectrumPeriods(
    {uid, objectId}: Selection,
    from: string,
    till: string,
    signal: AbortSignal,
) {
    let offset: number | undefined = 0
    while (offset !== undefined) {
        signal.throwIfAborted()
        const page = await getAcousticPeriods(uid, from, till, offset)
        signal.throwIfAborted()
        for (const period of page.items) {
            // CAcsQuery::setObjectId ограничивает выборку лишь при непустом ключе.
            if (objectId && (!period.objectIdKnown || period.objectId !== objectId)) continue
            if (period.acsTypes && !period.acsTypes.includes(1)) continue
            yield period
        }
        offset = page.nextOffset
    }
}

async function lastSpectrumDate(selection: Selection, signal: AbortSignal) {
    // Архив выдаёт периоды от новых к старым. Опору и вид проверяем только после выбора времени.
    const periods = spectrumPeriods(
        selection,
        '0001-01-01T00:00:00Z',
        '9999-12-31T23:59:59.999999Z',
        signal,
    )
    for await (const period of periods) {
        if (period.acsTypes) return period.ts
        const records = await readAcousticRecords(selection.uid, period, signal)
        if (records.some((record) => record.acsType === 1)) return period.ts
    }
}

function shiftSecond(date: string, seconds: number) {
    // Date отбрасывает доли меньше миллисекунды, сохраняем их отдельно.
    const fraction = (date.match(/\.(\d+)/)?.[1] ?? '').padEnd(6, '0')
    return (
        new Date(Date.parse(date) + seconds * 1000).toISOString().slice(0, 19) +
        '.' +
        fraction +
        'Z'
    )
}

/** Читает архивные спектры одной опоры в окне ±1 секунда, как CAcsQuery в Legacy. */
export async function readFulcrumSpectra(
    selection: Selection,
    signal: AbortSignal,
): Promise<SpectraEntry[]> {
    const {uid, aggregateName, pointNo, envelope, date} = selection
    const time = date && Date.parse(date) !== 0 ? date : await lastSpectrumDate(selection, signal)
    if (!time) return []
    const from = shiftSecond(time, -1)
    const till = shiftSecond(time, 1)
    const entries = new Map<string, SpectraEntry>()
    for await (const period of spectrumPeriods(selection, from, till, signal)) {
        if (period.ts < from || period.ts > till) continue
        const records = await readAcousticRecords(uid, period, signal)
        for (const record of records) {
            if (
                record.pointNo !== pointNo ||
                record.recordKind !== 'vector' ||
                record.acsType !== 1 ||
                record.acsMode !== (envelope ? 2 : 1)
            )
                continue
            const key = acousticRecordKey(uid, record)
            entries.set(key, {...record, uid, aggregateName, key, period})
        }
    }
    return [...entries.values()]
}
