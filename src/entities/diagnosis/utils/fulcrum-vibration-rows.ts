import type {Diagnosis} from '../model/diagnosis'

const horizontalDirections = [
    ['В', 'В'],
    ['Г', 'Г'],
    ['О', 'О'],
] as const
const verticalDirections = [
    ['О', 'О'],
    ['В', 'R1'],
    ['Г', 'R2'],
] as const
const format = new Intl.NumberFormat('ru-RU', {minimumFractionDigits: 2, maximumFractionDigits: 2})

/** Формирует строки выноски по измеренным направлениям выбранной опоры. */
export function fulcrumVibrationRows(
    vibrations: Diagnosis['vibrations'],
    fulcrumNumber: number,
    vertical = false,
) {
    const directions = vertical ? verticalDirections : horizontalDirections
    return directions.flatMap(([direction, label]) => {
        const value = vibrations?.find(
            (item) =>
                item.fulcrumNumber === fulcrumNumber &&
                item.direction === direction &&
                item.value != null,
        )?.value
        return value != null && value > 0 && Number.isFinite(value)
            ? [`${label} ${format.format(value)}`]
            : []
    })
}
