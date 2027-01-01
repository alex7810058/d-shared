import {machineSchema, type MachineValues} from './model'

export const temporaryMachineId = '???'
const storedUnassignedId = '????????'

/** Одинаково показывает старый и действующий коды неназначенной машины. */
export function displayMachineId(value: string) {
    return value === storedUnassignedId ? temporaryMachineId : value
}

/** Ограничение dies_unitid_no_legacy_placeholder_ck запрещает запись трёх вопросов в unit. */
export function storedMachineId(value: string) {
    return value === temporaryMachineId ? storedUnassignedId : value
}

/** Первое нажатие Escape закрывает только подсказки активного поля. */
export function keepMachineDialogOpen(event: KeyboardEvent) {
    if (event.target instanceof HTMLElement && event.target.dataset.machineSuggestions === 'open')
        event.preventDefault()
}

/** Отправляет только изменения доступных полей формы. */
export function machinePatch(before: MachineValues, after: MachineValues): Partial<MachineValues> {
    return {
        ...Object.fromEntries(
            Object.entries(after).filter(
                ([key, value]) =>
                    Object.hasOwn(machineSchema.shape, key) &&
                    value !== before[key as keyof MachineValues],
            ),
        ),
        ...(before.isVertical !== after.isVertical ? {reportId: after.reportId} : {}),
    }
}
