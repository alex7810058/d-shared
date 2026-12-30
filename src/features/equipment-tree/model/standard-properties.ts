import {z} from 'zod'

import type {EtalonCard} from '@/entities/etalon'
import {
    displayMachineId,
    machineSchema,
    machineIdSchema,
    machinePatch,
    masterShaftField,
    storedMachineId,
    temporaryMachineId,
} from '@/entities/machine-properties'

export type StandardProperties = z.infer<ReturnType<typeof standardFormSchema>>

/** При создании название машины также служит именем эталона в каталоге. */
export function standardFormSchema(
    create: boolean,
    savedIdentifier: string,
    shafts?: Parameters<typeof masterShaftField>[0],
) {
    return machineSchema.extend({
        masterShaftNo: masterShaftField(shafts),
        name: create
            ? z
                  .string()
                  .trim()
                  .min(1, 'Введите название эталона.')
                  .max(300, 'Название эталона не должно превышать 300 символов.')
            : machineSchema.shape.name,
        unitid: machineIdSchema.or(z.literal(savedIdentifier)),
    })
}

/** Каталожное имя не подставляется в название машины или в связь. */
export function standardValues(card: EtalonCard | null): StandardProperties {
    const p = card?.snapshot.properties
    const name = typeof p?.name === 'string' ? p.name : ''
    return {
        name,
        unitid:
            typeof p?.unitid === 'string' && p.unitid
                ? displayMachineId(p.unitid)
                : temporaryMachineId,
        monitoring: p?.monitoring === true,
        isVertical: name.includes('(В)'),
        maxInspectIntervalDays:
            typeof p?.maxInspectIntervalDays === 'number' ? p.maxInspectIntervalDays : 100,
        masterShaftNo: typeof p?.masterShaftNo === 'number' ? p.masterShaftNo : card ? null : 1,
        reportId: typeof p?.reportId === 'number' ? p.reportId : -1,
    }
}

/** Передаёт только изменённые значения и сохраняет незаполненные поля старого снимка. */
export function standardPatch(card: EtalonCard | null, values: StandardProperties) {
    const base = standardValues(card)
    const patch = machinePatch(base, {...values, unitid: values.unitid || temporaryMachineId})
    if (patch.unitid !== undefined) patch.unitid = storedMachineId(patch.unitid)
    return patch
}
