import {sha256} from '@noble/hashes/sha256'
import {bytesToHex} from '@noble/hashes/utils'
import {z} from 'zod'

import type {SpectraEntry} from '@/features/measurement-selection'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import type {SpectrumSeries} from '../model/spectra'

const chunkSize = 8192
const physicalAxisSchema = z.object({
    available: z.literal(true),
    origin: z.number(),
    step: z.number().positive(),
    source: z.string().optional(),
})
const unavailableAxisSchema = z.object({
    available: z.literal(false),
    reason: z.string().optional(),
})
const payloadSha = z.string().regex(/^[a-fA-F0-9]{64}$/)

type SpectrumRecord = Pick<
    SpectraEntry,
    'uid' | 'source' | 'recordId' | 'acsType' | 'acsMode' | 'sampleCount' | 'payloadSha256'
> & {unitId?: string}

export class SpectrumAxisUnavailable extends Error {
    readonly reason: string

    constructor(reason: string) {
        super('Сервер не подтвердил частотную ось спектра')
        this.reason = reason
    }
}

export class SpectrumDataInvalid extends Error {}

function readChunk(entry: SpectrumRecord, offset: number, count: number) {
    const {uid, unitId, source, recordId, acsType, acsMode} = entry
    const saved = source === 'savedMeasurements'
    if (saved && !unitId) throw new Error('Отсутствует исходный идентификатор агрегата')
    const selector = saved ? {unitId} : {uid}
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.getAcousticSeries,
            data: {...selector, source, recordKind: 'vector', recordId, offset, count},
        },
        (data) => {
            const schema = z.object({
                uid: z.literal(saved ? null : uid),
                source: z.literal(source),
                recordKind: z.literal('vector'),
                recordId: z.literal(recordId),
                contractVersion: z.literal(1),
                acsType: z.literal(acsType),
                acsMode: z.literal(acsMode),
                offset: z.literal(offset),
                count: z.number().int().min(0).max(chunkSize),
                totalSampleCount: z.number().int().min(0).max(1_048_576),
                hasMore: z.boolean(),
                encoding: z.literal('float32le-base64'),
                payloadBase64: z.base64(),
                payloadSha256: payloadSha.nullish(),
                axis: z.discriminatedUnion('available', [
                    physicalAxisSchema.extend({unit: z.literal(acsType === 2 ? 's' : 'Hz')}),
                    unavailableAxisSchema,
                ]),
            })
            return saved
                ? schema
                      .extend({
                          unitId: z.literal(unitId),
                          databaseWritePerformed: z.literal(false),
                          payloadSha256: payloadSha,
                      })
                      .parse(data)
                : schema.parse(data)
        },
    )
}

type SeriesAxis = Awaited<ReturnType<typeof readChunk>>['axis']

function matchesAxis(first: SeriesAxis, current: SeriesAxis, checkSource: boolean) {
    if (!first.available) return !current.available && current.reason === first.reason
    return (
        current.available &&
        current.origin === first.origin &&
        current.step === first.step &&
        (!checkSource || current.source === first.source)
    )
}

/** Читает спектр или сигнал по частям и проверяет согласованность оси и отсчётов. */
export async function readSpectrumSeries(
    entry: SpectrumRecord,
    signal: AbortSignal,
): Promise<SpectrumSeries | null> {
    signal.throwIfAborted()
    const saved = entry.source === 'savedMeasurements'
    const isSignal = entry.acsType === 2
    const firstCount =
        saved && entry.sampleCount ? Math.min(chunkSize, entry.sampleCount) : chunkSize
    const first = await readChunk(entry, 0, firstCount)
    signal.throwIfAborted()
    const {axis, totalSampleCount} = first
    const checkHash = saved || isSignal
    const expectedSha = (
        entry.payloadSha256 ?? (saved ? undefined : first.payloadSha256)
    )?.toUpperCase()
    if (
        (saved || (isSignal && entry.sampleCount !== undefined)) &&
        entry.sampleCount !== totalSampleCount
    ) {
        throw new SpectrumDataInvalid('Число отсчётов не соответствует записи')
    }
    if (checkHash && !expectedSha)
        throw new SpectrumDataInvalid('Отсутствует контрольная сумма записи')
    if (!axis.available && !isSignal) {
        if (saved) throw new SpectrumAxisUnavailable(axis.reason ?? 'Причина не указана')
        return null
    }

    const hash = checkHash ? sha256.create() : undefined
    const amplitudes = new Float32Array(totalSampleCount)
    let chunk = first
    while (true) {
        const {offset, count, hasMore} = chunk
        const end = offset + count
        if (
            chunk.totalSampleCount !== totalSampleCount ||
            count !== Math.min(chunkSize, totalSampleCount - offset) ||
            hasMore !== end < totalSampleCount ||
            !matchesAxis(axis, chunk.axis, checkHash) ||
            (checkHash && chunk.payloadSha256?.toUpperCase() !== expectedSha)
        )
            throw new SpectrumDataInvalid('Части ряда не согласованы')

        const bytes = atob(chunk.payloadBase64)
        if (bytes.length !== count * 4) throw new SpectrumDataInvalid('Повреждены отсчёты ряда')
        const decoded = Uint8Array.from(bytes, (byte) => byte.charCodeAt(0))
        hash?.update(decoded)
        const raw = new DataView(decoded.buffer)
        for (let index = 0; index < count; index++) {
            amplitudes[offset + index] = raw.getFloat32(index * 4, true)
        }
        if (!hasMore) break
        chunk = await readChunk(
            entry,
            end,
            saved ? Math.min(chunkSize, totalSampleCount - end) : chunkSize,
        )
        signal.throwIfAborted()
    }
    if (hash && bytesToHex(hash.digest()).toUpperCase() !== expectedSha) {
        throw new SpectrumDataInvalid('Контрольная сумма ряда не совпадает')
    }
    if (!axis.available) return {axisUnit: 'sample', origin: 0, step: 1, amplitudes}
    if (axis.unit === 's') {
        return {axisUnit: 'ms', origin: axis.origin * 1000, step: axis.step * 1000, amplitudes}
    }
    return {axisUnit: 'Hz', origin: axis.origin, step: axis.step, amplitudes}
}
