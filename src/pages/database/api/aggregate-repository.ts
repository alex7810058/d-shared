import {z} from 'zod'

import {type MachineValues} from '@/entities/machine-properties'
import {ApiResponseError, apiIfaces, apiMethods, diezApi, getUnitList} from '@/shared/api'

import {copyCreationRefusal} from './aggregate-copy-errors'
import {aggregateIdentityRefusal, CreatedAggregateUnconfirmedError} from './create-from-standard'

const aggregate = z.object({
    id: z.number().int().positive(),
    name: z.string(),
    deleted_at: z.string().nullable(),
})

export const aggregateRepository = {
    async create(
        data: {
            name: string
            unitid: string
            placement_id: number
            properties: Omit<MachineValues, 'name' | 'unitid' | 'isVertical'>
        },
        isCurrent = () => true,
    ) {
        const created = await diezApi
            .request(
                {iface: apiIfaces.unit, method: apiMethods.create, data},
                (value) => z.object({id: z.number().int().positive()}).parse(value),
                {isCurrent},
            )
            .catch((error: unknown) => {
                if (error instanceof ApiResponseError) {
                    const refusal = aggregateIdentityRefusal(error) ?? copyCreationRefusal(error)
                    if (refusal) throw refusal
                }
                throw new CreatedAggregateUnconfirmedError(undefined, data.unitid)
            })
        const expected = data.properties
        try {
            await diezApi.request(
                {iface: apiIfaces.unit, method: apiMethods.getProperties, data: {id: created.id}},
                (value) => {
                    z.object({
                        id: z.literal(created.id),
                        name: z.literal(data.name),
                        unitid: z.literal(data.unitid),
                        rawMaxInspectIntervalDays: z.literal(expected.maxInspectIntervalDays),
                        properties: z.object({
                            masterShaftNo: z.literal(expected.masterShaftNo),
                            monitoring: z.literal(expected.monitoring),
                            reportId: z.literal(expected.reportId),
                        }),
                    }).parse(value)
                },
                {isCurrent},
            )
        } catch {
            throw new CreatedAggregateUnconfirmedError(created.id, data.unitid)
        }
        return created
    },
    async remove(id: number) {
        return diezApi.request(
            {
                iface: apiIfaces.unit,
                method: apiMethods.update,
                data: {id, deleted_at: new Date().toISOString()},
            },
            (value) => {
                const result = z.object({id: z.number(), deleted_at: z.string()}).parse(value)
                if (result.id !== id) throw new Error('Не удалось подтвердить удаление')
                return result
            },
        )
    },
    parse(data: unknown, id: number) {
        const list = z
            .union([
                z.array(aggregate),
                z.object({rows: z.array(aggregate)}),
                z.object({data: z.array(aggregate)}),
            ])
            .parse(data)
        const rows = Array.isArray(list) ? list : 'rows' in list ? list.rows : list.data
        const result = rows.find((row) => row.id === id && row.deleted_at === null)
        if (!result) throw new Error('Агрегат не найден')
        return result
    },
    async get(id: number) {
        return this.parse(await getUnitList(), id)
    },
    async rename(id: number, name: string) {
        return diezApi.request(
            {iface: apiIfaces.unit, method: apiMethods.update, data: {id, name}},
            (data) => {
                const result = z.object({id: z.number(), name: z.string()}).parse(data)
                if (result.id !== id || result.name !== name)
                    throw new Error('Не удалось подтвердить сохранение')
                return result
            },
        )
    },
}
