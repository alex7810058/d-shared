import type {ManualInput, ManualValue} from '../model/diagnosis-manual-input'

/** Форматирует сохранённые значения для повторного ввода, оставляя пропуски пустыми. */
export function initialManualValues(fields: ManualInput[]) {
    return fields.map(({initialValue}) => initialValue?.toString().replace('.', ',') ?? '')
}

/** Привязывает заполненные поля к исходным назначениям, включая нулевые значения. */
export function submittedManualValues(
    fields: ManualInput[],
    values: (number | null)[],
): ManualValue[] {
    return fields.flatMap(({key}, index) => {
        const value = values[index]
        return value == null ? [] : [{key, value}]
    })
}
