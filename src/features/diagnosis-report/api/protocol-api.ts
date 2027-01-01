import {z} from 'zod'

import {readApplicationSettings} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'
import {apiIfaces, apiMethods, diezApi, receiveReport, parseApiResponse} from '@/shared/api'

import type {ReportDraft} from '../model/report-template'

const formats = z.enum(['pdf', 'docx', 'odt'])
export type ReportFormat = z.infer<typeof formats>
const mimeTypes = {
    pdf: 'application/pdf',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    odt: 'application/vnd.oasis.opendocument.text',
}
const ackSchema = z.object({
    accepted: z.literal(true),
    repairOrder: z.boolean().optional(),
    diagnosisRunId: z.string(),
    reportId: z.int().nonnegative(),
    outFormat: formats,
    topic: z.string(),
})
const fileSchema = z.object({
    diagnosisRunId: z.string(),
    reportId: z.int().nonnegative(),
    format: formats,
    mimeType: z.string(),
    fileName: z.string().regex(/^[\w.-]+\.(pdf|docx|odt)$/i),
    byteLength: z.number().int().positive(),
    dataBase64: z.string().min(1),
})

function parseFile(data: unknown, diagnosisRunId: string, reportId: number, format: ReportFormat) {
    const file = fileSchema.parse(parseApiResponse(data))
    if (file.diagnosisRunId !== diagnosisRunId) throw new Error('Получен протокол другого диагноза')
    if (file.reportId !== reportId) throw new Error('Получен протокол по другому шаблону')
    if (
        file.format !== format ||
        file.mimeType !== mimeTypes[format] ||
        !file.fileName.toLowerCase().endsWith('.' + format)
    )
        throw new Error('Получен протокол другого формата')
    const decoded = atob(file.dataBase64)
    if (
        decoded.length !== file.byteLength ||
        !decoded.startsWith(format === 'pdf' ? '%PDF-' : 'PK\x03\x04')
    ) {
        throw new Error('Повреждён файл ' + format.toUpperCase())
    }
    return {
        name: file.fileName,
        blob: new Blob([Uint8Array.from(decoded, (char) => char.charCodeAt(0))], {
            type: file.mimeType,
        }),
    }
}

/** Формирует файл по сохранённому диагнозу и получает его из отдельной подписки NATS. */
export async function getProtocolFile(
    runId: number,
    reportId: number,
    signal: AbortSignal,
    draft?: ReportDraft,
    format: ReportFormat = 'pdf',
    repairOrder?: {uid: number; expected: {code: string; name: string}[]},
) {
    const diagnosisRunId = String(runId)
    const {hierarchy, reportDetails} = readApplicationSettings(useSessionStore.getState().user?.id)
    const result = await receiveReport(signal, async (topic) => {
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
        await diezApi.request(
            {
                iface: apiIfaces.report,
                method: apiMethods.prepareReport,
                data: {
                    diagnosisRunId,
                    hierarchy,
                    reportId,
                    outFormat: format,
                    topic,
                    ...(draft && {draft}),
                    ...(reportDetails && {details: reportDetails}),
                    ...(repairOrder ? {repairOrder: {...repairOrder, timeZone}} : {timeZone}),
                },
            },
            (data) => {
                const ack = ackSchema.parse(data)
                if (repairOrder && !ack.repairOrder)
                    throw new Error('Сервер ещё не поддерживает печать нарядов')
                if (
                    ack.diagnosisRunId !== diagnosisRunId ||
                    ack.reportId !== reportId ||
                    ack.outFormat !== format ||
                    ack.topic !== topic
                )
                    throw new Error('Подтверждение относится к другому протоколу')
            },
        )
    })
    return parseFile(result, diagnosisRunId, reportId, format)
}

/** Запрашивает PDF с проверкой состава работ при печати индивидуального наряда. */
export function getProtocolPdf(
    runId: number,
    reportId: number,
    signal: AbortSignal,
    draft?: ReportDraft,
    repairOrder?: {uid: number; expected: {code: string; name: string}[]},
) {
    return getProtocolFile(runId, reportId, signal, draft, 'pdf', repairOrder)
}
