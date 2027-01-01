import {zodResolver} from '@hookform/resolvers/zod'
import {useQueryClient} from '@tanstack/react-query'
import {useMemo, useState} from 'react'
import {useForm} from 'react-hook-form'
import {toast} from 'sonner'
import type {z} from 'zod'

import {displayMachineId, machinePatch, storedMachineId} from '@/entities/machine-properties'
import {apiIfaces, apiMethods, ApiResponseError, diezApi, queryKeys} from '@/shared/api'

import {propertyFormSchema, type PropertyForm} from '../model/aggregate-properties'
import {aggregatePropertiesSchema} from './useAggregateProperties'

type Data = z.infer<typeof aggregatePropertiesSchema>
function toForm(data: Data): PropertyForm {
    return {
        unitid: displayMachineId(data.unitid),
        name: data.name,
        isVertical: data.isVertical,
        masterShaftNo: data.properties.masterShaftNo,
        maxInspectIntervalDays: data.rawMaxInspectIntervalDays,
        monitoring: data.properties.monitoring,
        reportId: data.properties.reportId,
    }
}
/** Управляет проверкой, записью и восстановлением свойств рабочего агрегата. */
export function useAggregatePropertiesForm(
    data: Data,
    reload: () => Promise<Data>,
    close: () => void,
    setBusy: (busy: boolean) => void,
) {
    const client = useQueryClient()
    const [base, setBase] = useState(() => toForm(data))
    const [uncertain, setUncertain] = useState(false)
    const schema = useMemo(
        () => propertyFormSchema(base.unitid, data.availableMasterShafts),
        [base.unitid, data.availableMasterShafts],
    )
    const form = useForm<PropertyForm>({
        defaultValues: {
            ...base,
            masterShaftNo:
                base.masterShaftNo ??
                data.availableMasterShafts.find((s) => s.number !== null)?.number ??
                null,
        },
        resolver: zodResolver(schema),
    })
    const refreshIdentity = async (current: Data) => {
        if (Object.keys(machinePatch(base, toForm(current))).length)
            await client.invalidateQueries({queryKey: queryKeys.database.aggregate(current.id)})
        await client.invalidateQueries({queryKey: queryKeys.equipment.units})
    }
    const save = form.handleSubmit(async (values) => {
        const patch = machinePatch(base, values)
        if (patch.unitid !== undefined) patch.unitid = storedMachineId(patch.unitid)
        if (!Object.keys(patch).length) return close()
        setBusy(true)
        try {
            await diezApi.request(
                {
                    iface: apiIfaces.unit,
                    method: apiMethods.updateProperties,
                    data: {id: data.id, properties: patch},
                },
                (value) => {
                    const parsed = aggregatePropertiesSchema.parse(value)
                    if (parsed.id !== data.id) throw Error('Неверный агрегат')
                    if (
                        patch.unitid !== undefined &&
                        storedMachineId(parsed.unitid) !== patch.unitid
                    )
                        throw Error('Сервер вернул другой идентификатор агрегата')
                    return parsed
                },
            )
            const result = await reload()
            if (Object.keys(machinePatch(toForm(result), values)).length)
                throw Error('Сохранённые свойства отличаются от введённых.')
            setBase(toForm(result))
            form.reset(toForm(result))
            client.setQueryData(queryKeys.database.aggregateProperties(data.id), result)
            await refreshIdentity(result)
            close()
        } catch (failure) {
            if (
                failure instanceof ApiResponseError &&
                failure.message.split(':', 1)[0] === 'AGGREGATE_MASTER_SHAFT_UNRESOLVED'
            ) {
                const message = 'Задающий вал не найден. Проверьте состав валов.'
                form.setError('masterShaftNo', {type: 'server', message})
                toast.error(message)
                return
            }
            if (
                failure instanceof ApiResponseError &&
                failure.message.split(':', 1)[0] === 'AGGREGATE_COPY_NAME_DUPLICATE'
            ) {
                const message = 'В этой группе уже есть агрегат с таким названием.'
                form.setError('name', {type: 'server', message}, {shouldFocus: true})
                toast.error(message)
                return
            }
            if (
                failure instanceof ApiResponseError &&
                failure.message.split(':', 1)[0] === 'AGGREGATE_UNITID_DUPLICATE'
            ) {
                const message = 'Идентификатор уже занят.'
                form.setError('unitid', {type: 'server', message}, {shouldFocus: true})
                toast.error(message)
                return
            }
            setUncertain(true)
            toast.warning('Не удалось подтвердить сохранение. Перечитайте свойства перед повтором.')
        } finally {
            setBusy(false)
        }
    })
    const refresh = async () => {
        setBusy(true)
        try {
            const current = await reload()
            const updated = toForm(current)
            const edits = machinePatch(base, form.getValues())
            form.reset(updated)
            if (Object.keys(edits).length)
                form.reset({...updated, ...edits}, {keepDefaultValues: true})
            setBase(updated)
            await refreshIdentity(current)
            setUncertain(false)
            toast.success('Данные обновлены. Проверьте свои изменения перед повторным сохранением.')
        } catch {
            toast.error('Не удалось перечитать свойства. Повторная запись заблокирована.')
        } finally {
            setBusy(false)
        }
    }
    const afterExchange = async () => {
        try {
            const updated = toForm(await reload())
            setBase(updated)
            form.reset(updated)
            setUncertain(false)
        } catch {
            setUncertain(true)
            toast.error('Не удалось перечитать свойства после обновления.')
        }
    }
    return {form, save, uncertain, refresh, afterExchange}
}
