import type {QueryClient} from '@tanstack/react-query'

import {queryKeys} from '@/shared/api'

export {etalonApi, etalonSummarySchema, type EtalonSummary, type EtalonCard} from './api/etalon-api'

/** Отделяет ключ узла R13 от ключа рабочего агрегата с тем же номером. */
export function etalonNodeId(id: number) {
    return `unit:standard:${id}`
}

const nodePattern = /^unit:standard:([1-9]\d*)$/

/** Отличает узел R13 от папки, рабочего агрегата и составного ключа старого каталога. */
export function isEtalonNodeId(nodeId: string) {
    return Number.isSafeInteger(Number(nodePattern.exec(nodeId)?.[1]))
}

/** Проверяет ключ выбранного узла перед запросом карточки R13. */
export function parseEtalonNodeId(nodeId: string) {
    const id = Number(nodePattern.exec(nodeId)?.[1])
    if (!Number.isSafeInteger(id)) throw Error('Некорректный идентификатор эталона')
    return id
}

/** Обновляет список выбора, дерево с папками и при внешней правке конкретную карточку. */
export async function invalidateEtalons(client: QueryClient, nodeId?: string) {
    await Promise.all([
        client.invalidateQueries({queryKey: queryKeys.etalons}),
        client.invalidateQueries({queryKey: queryKeys.equipment.standards}),
        nodeId && client.invalidateQueries({queryKey: queryKeys.database.standard(nodeId)}),
    ])
}
