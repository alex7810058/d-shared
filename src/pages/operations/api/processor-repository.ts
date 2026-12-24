import {apiIfaces, diezApi} from '@/shared/api'
import type {ProcessorRecord} from '@/pages/operations/model/processor'

export type GetDspProcessorsResponse = {
    catalogSource: string
    contractVersion: number
    count: number
    databaseWritePerformed: boolean
    processors: ProcessorRecord[]
}

function assertProcessorsResponse(raw: unknown): GetDspProcessorsResponse {
    if (typeof raw !== 'object' || raw === null) {
        throw new Error('Некорректный ответ сервера: getDspProcessors')
    }
    const response = raw as Record<string, unknown>
    if (!Array.isArray(response.processors)) {
        throw new Error('Некорректный ответ: отсутствует поле processors')
    }
    if (typeof response.count !== 'number') {
        throw new Error('Некорректный ответ: отсутствует поле count')
    }
    return response as unknown as GetDspProcessorsResponse
}

/** Получает список обработчиков. */
export function getDspProcessors(): Promise<GetDspProcessorsResponse> {
    return diezApi.request<GetDspProcessorsResponse>(
        {
            iface: apiIfaces.diaes,
            method: 'getDspProcessors',
            data: {},
        },
        assertProcessorsResponse,
    )
}
