import {z} from 'zod'

import {etalonSummarySchema, type EtalonCard} from '@/entities/etalon'
import {
    displayMachineId,
    machineSchema,
    machineIdSchema,
    masterShaftField,
    temporaryMachineId,
    type MachineValues,
} from '@/entities/machine-properties'

/** При создании из эталона имя и код могут быть назначены по данным источника. */
export function createSchema(card: EtalonCard | null) {
    return machineSchema
        .extend({
            masterShaftNo: masterShaftField(card?.snapshot.availableMasterShafts),
            name: z
                .string()
                .trim()
                .max(
                    card ? 300 : 500,
                    card
                        ? 'Название копии не должно превышать 300 символов.'
                        : 'Название не должно превышать 500 символов.',
                ),
            unitid: z.string().trim().pipe(machineIdSchema),
            standard: etalonSummarySchema.nullable(),
        })
        .refine(({standard, name}) => !!standard || !!name, {
            path: ['name'],
            message: 'Введите название',
        })
        .refine(({standard, unitid}) => !!standard || !!unitid, {
            path: ['unitid'],
            message: 'Введите идентификатор',
        })
}

export type CreateInput = z.input<ReturnType<typeof createSchema>>
export type CreateValues = z.output<ReturnType<typeof createSchema>>

/** У пустого агрегата вал №1 резервируется до добавления первого вала. */
export function initialMachine(card: EtalonCard | null): MachineValues {
    const snapshot = card?.snapshot
    const source = snapshot?.properties
    const first = snapshot?.availableMasterShafts?.find((s) => s.number !== null)?.number
    const code = typeof source?.unitid === 'string' ? source.unitid.trim() : ''
    return {
        name: '',
        // Для назначенного кода выбор свободного суффикса остаётся за сервером.
        unitid:
            card && (!code || displayMachineId(code) === temporaryMachineId)
                ? temporaryMachineId
                : '',
        isVertical: source?.isVertical === true,
        monitoring: source?.monitoring === true,
        masterShaftNo:
            typeof source?.masterShaftNo === 'number' ? source.masterShaftNo : (first ?? 1),
        maxInspectIntervalDays:
            typeof source?.maxInspectIntervalDays === 'number'
                ? source.maxInspectIntervalDays
                : 100,
        reportId: typeof source?.reportId === 'number' ? source.reportId : -1,
    }
}
