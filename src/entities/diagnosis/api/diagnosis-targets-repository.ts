import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

const index = z.number().int().nonnegative()
const concreteSchema = z.object({
    uid: z.number().int().positive(),
    blocks: z.array(z.object({blockNumber: index, firstShaft: index})),
    diagnosticStates: z.array(
        z.object({
            offset: index,
            stateName: z.string(),
            processorName: z.string(),
            elementNumber: index,
            physicalFulcrumNos: z.array(z.number().int().positive()),
            physicalFulcrumResolutionComplete: z.boolean(),
        }),
    ),
    targetObjects: z.array(
        z.object({
            objectOffset: index,
            pointNo: z.number().int().positive(),
            targetEntryNo: index,
            targetNo: index,
            blockNumber: index,
            shaftPosition: index.nullable(),
            elementNumber: index,
        }),
    ),
})
const graphSchema = z.object({
    states: z.array(
        z.object({
            sourceId: z.number().int().positive(),
            targetClassId: index,
            targetNumber: index,
        }),
    ),
})
export type ConcreteConfiguration = z.infer<typeof concreteSchema>
export type StateGraph = z.infer<typeof graphSchema>
export type ParameterTarget = {name: string; entry: number}

/** Проверяет транспорт и принадлежность расчётной конфигурации выбранному агрегату. */
export function parseConcreteConfiguration(data: unknown, uid: number): ConcreteConfiguration {
    const envelope = z.object({uid: z.literal(uid), configurationJson: z.string()}).parse(data)
    const configuration = concreteSchema.parse(JSON.parse(envelope.configurationJson))
    if (configuration.uid !== uid) throw Error('Конфигурация другого агрегата')
    return configuration
}

/** Читает классы и номера целей из справочного графа, не из измерительных локаторов. */
export function parseStateGraph(data: unknown): StateGraph {
    const envelope = z.object({graphJson: z.string()}).parse(data)
    return graphSchema.parse(JSON.parse(envelope.graphJson))
}

/** Читает классы целей параметров; неподтверждённые записи не получают класс по умолчанию. */
export function parseParameterTargets(data: unknown): ParameterTarget[] {
    const envelope = z
        .object({
            items: z.array(
                z.object({
                    name: z.string(),
                    details: z.object({
                        targetEntryNumber: z.unknown(),
                        sourceName: z.unknown().optional(),
                    }),
                }),
            ),
        })
        .parse(data)
    return envelope.items.flatMap((item) => {
        const raw = item.details.targetEntryNumber
        const entry =
            typeof raw === 'number'
                ? raw
                : typeof raw === 'string' && /^\d+$/.test(raw)
                  ? Number(raw)
                  : NaN
        const source = item.details.sourceName
        const name = typeof source === 'string' && source.trim() ? source : item.name
        return Number.isSafeInteger(entry) && entry >= 0 && entry <= 13 ? [{name, entry}] : []
    })
}

export const diagnosisTargetsRepository = {
    configuration: (uid: number) =>
        diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.getDiagnosticConcreteUnitConfiguration,
                data: {uid},
            },
            (data) => parseConcreteConfiguration(data, uid),
        ),
    graph: () =>
        diezApi.request(
            {
                iface: apiIfaces.hub,
                method: apiMethods.getDiagnosticReferenceStateGraph,
                data: {},
            },
            parseStateGraph,
        ),
    parameters: () =>
        diezApi.request(
            {
                iface: apiIfaces.diaes,
                method: apiMethods.getReferenceParameters,
                data: {},
            },
            parseParameterTargets,
        ),
}
