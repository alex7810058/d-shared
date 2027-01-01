import {vi} from 'vitest'

import {apiIfaces, apiMethods, ApiResponseError, diezApi} from '@/shared/api'

/** Снимок R13, для которого ключ агрегата-источника отсутствует. */
export function editorCard() {
    return {
        contractVersion: 1 as const,
        etalonId: 20,
        revision: 1,
        name: 'Эталон А',
        parentCategoryId: null,
        sourceUnitId: null,
        archived: false as const,
        databaseWritePerformed: false,
        deviceWritePerformed: false,
        snapshot: {
            version: 1 as const,
            properties: {
                name: 'Насос',
                unitid: 'A',
                masterShaftNo: 1,
                monitoring: true,
                templateName: 'Связь',
            },
            configuration: {
                blocks: [{id: 'b', name: 'Блок', custom: 7, first_shaft: '1', first_fulcrum: '1'}],
                shafts: [{id: 's', block: 'b', number: 1}],
                fulcrums: [
                    {id: 'f1', shaft: 's', number: 1},
                    {id: 'f2', shaft: 's', number: 2},
                ],
                transmissions: [],
                supplements: [],
                bearings: [{id: 'br', fulcrumId: 'f1', catalogItemId: 15}],
            },
            defects: [] as unknown[],
            images: {
                functional: 'data:image/png;base64,AA==',
                cinematic: 'data:image/png;base64,BB==',
            },
            markup: {
                id: '__fp__',
                _texts: [{id: 't', text: 'Текст'}],
                _fulcrum_placements: {f1: {number: 1}},
            },
        },
    }
}

/** Имитирует два окна с общей записью и атомарной проверкой ревизии в R13. */
export function editorTransport() {
    const card = editorCard()
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface !== apiIfaces.unit) throw Error('Лишний запрос')
        if (args.method === apiMethods.getEtalon) return parse(structuredClone(card))
        if (args.method !== apiMethods.saveEtalon) throw Error('Лишняя операция')
        const data = structuredClone(args.data) as {
            expectedRevision: number
            configuration?: {shafts?: {id: string}[]}
            images?: object
            properties?: object
            defects?: unknown[]
        }
        if (data.expectedRevision !== card.revision)
            throw new ApiResponseError('ETALON_REVISION_CONFLICT')
        const {configuration, images, properties, defects} = data
        const marker = configuration?.shafts?.find((item) => item.id === '__fp__')
        if (marker && configuration?.shafts) {
            Object.assign(card.snapshot.markup, marker)
            configuration.shafts = configuration.shafts.filter((item) => item.id !== '__fp__')
        }
        Object.assign(card.snapshot.configuration, configuration)
        Object.assign(card.snapshot.images, images)
        Object.assign(card.snapshot.properties, properties)
        if (defects) card.snapshot.defects = defects
        card.revision++
        return parse({...structuredClone(card), databaseWritePerformed: true, changed: true})
    })
    return {card, request}
}
