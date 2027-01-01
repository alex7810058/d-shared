import type {CatalogItemBase} from '@/entities/catalog'
import type {JsonObject, JsonValue} from '@/shared/api'

import {bearingRollingGeometryFields, bearingSlideGeometryFields} from './geometry-fields'
import type {
    BearingDetails,
    BearingDto,
    BearingFormValues,
    BearingKind,
    BearingPrefillSource,
} from './types'

const EMPTY_FORM: BearingFormValues = {
    name: '',
    firmId: '',
    kind: 'rolling',
    d_in_mm: '',
    d_out_mm: '',
    d_roller_mm: '',
    rollers_cnt: '',
    contact_angle_deg: '',
    d_shaft_mm: '',
    journal_pad_cnt: '',
    radial_clearance_mm: '',
    thrust_pad_cnt: '',
    axial_clearance_mm: '',
    type_id: null,
}

/** Возвращает начальные значения новой карточки подшипника. */
export function emptyBearing(): BearingFormValues {
    return {...EMPTY_FORM}
}

function isRecord(value: JsonValue): value is JsonObject {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
}

/** Отличает штатную модель от записи без сведений о происхождении. */
export function bearingOriginLabel(details: JsonValue): string {
    const userDefined = isRecord(details) ? details.userDefined : undefined
    if (userDefined === true) return 'Записан пользователем'
    if (userDefined === false) return 'Штатный подшипник'
    return 'Происхождение неизвестно'
}

/** Определяет класс модели, считая старые записи без класса подшипниками качения. */
export function bearingKindFromDetails(details: JsonValue): BearingKind {
    return isRecord(details) && details.kind === 'slide' ? 'slide' : 'rolling'
}

function pickString(source: Record<string, unknown>, key: string): string {
    const value = source[key]
    if (value === null || value === undefined) return ''
    if (typeof value === 'string') return value
    if (typeof value === 'number' && Number.isFinite(value)) return String(value)
    return ''
}

function numericFieldValue(value: unknown): string {
    const number = readBearingNumber(value)
    return number === undefined ? '' : String(number)
}

/** Разбирает details из ответа API в плоскую форму. Битый details → пустая форма. */
export function toFormValues(
    item: CatalogItemBase | null,
    firmId = '',
    initialTypeId?: number,
): BearingFormValues {
    const fallbackType = initialTypeId === undefined ? null : String(initialTypeId)
    if (!item) return {...emptyBearing(), firmId, type_id: fallbackType}

    const details = isRecord(item.details) ? item.details : {}
    const kind = bearingKindFromDetails(details)

    return {
        name: item.name,
        firmId,
        kind,
        d_in_mm: numericFieldValue(details.d_in_mm),
        d_out_mm: numericFieldValue(details.d_out_mm),
        d_roller_mm: numericFieldValue(details.d_roller_mm),
        rollers_cnt: numericFieldValue(details.rollers_cnt),
        contact_angle_deg: numericFieldValue(details.contact_angle_deg),
        d_shaft_mm: numericFieldValue(details.d_shaft_mm),
        journal_pad_cnt: numericFieldValue(details.journal_pad_cnt),
        radial_clearance_mm: numericFieldValue(details.radial_clearance_mm),
        thrust_pad_cnt: numericFieldValue(details.thrust_pad_cnt),
        axial_clearance_mm: numericFieldValue(details.axial_clearance_mm),
        type_id: pickString(details, 'type_id') || fallbackType,
    }
}

/** Определяет, показывать ли у подшипника качения коэффициенты вместо размеров. */
export function isBearingCoefficientFirm(name: string | undefined): boolean {
    return name?.endsWith('_coef') ?? false
}

/** Сравнивает названия видов одной фирмы без учёта регистра и пробелов по краям. */
export function hasBearingTypeName(name: string, existingNames: string[]): boolean {
    const normalized = name.trim().toLocaleLowerCase('ru')
    return existingNames.some((value) => value.trim().toLocaleLowerCase('ru') === normalized)
}

/** Возвращает доступные виды фирмы и уже назначенный модели вложенный вид. */
export function bearingTypeOptions(
    items: CatalogItemBase[] | undefined,
    firmId: number | undefined,
    selectedTypeId?: number,
) {
    return (items ?? []).filter(
        (item) =>
            !item.deleted_at &&
            item.details === null &&
            (item.parent_id === firmId || item.id === selectedTypeId),
    )
}

/** Читает конечное десятичное значение параметра подшипника из числа или строки. */
export function readBearingNumber(value: unknown): number | undefined {
    if (typeof value !== 'string' && typeof value !== 'number') return undefined
    const input = String(value).trim().replace(',', '.')
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(input)) return undefined
    const number = Number(input)
    return Number.isFinite(number) ? number : undefined
}

/** Возвращает видимые числовые параметры новой модели при совпадении класса и единиц. */
export function toBearingPrefill(
    {item: {details}, firmName}: BearingPrefillSource,
    kind: BearingKind,
    targetFirmName: string,
): Partial<BearingFormValues> {
    if (!isRecord(details) || bearingKindFromDetails(details) !== kind) return {}
    if (
        kind === 'rolling' &&
        isBearingCoefficientFirm(firmName) !== isBearingCoefficientFirm(targetFirmName)
    )
        return {}

    const fields = kind === 'rolling' ? bearingRollingGeometryFields : bearingSlideGeometryFields
    const values: Partial<BearingFormValues> = {}
    for (const [key] of fields) {
        const number = readBearingNumber(details[key])
        if (number !== undefined) values[key] = String(number)
    }
    return values
}

/**
 * Собирает details из формы. Поля не выбранного вида отбрасываются,
 * чтобы в API не уезжали лишние ключи: подшипник качения не тащит
 * slide-поля и наоборот.
 */
export function toDetails(values: BearingFormValues): BearingDetails {
    if (values.kind === 'rolling') {
        return {
            kind: 'rolling',
            d_in_mm: values.d_in_mm,
            d_out_mm: values.d_out_mm,
            d_roller_mm: values.d_roller_mm,
            rollers_cnt: values.rollers_cnt,
            contact_angle_deg: values.contact_angle_deg,
            type_id: values.type_id,
        }
    }
    return {
        kind: 'slide',
        d_shaft_mm: values.d_shaft_mm,
        journal_pad_cnt: values.journal_pad_cnt,
        radial_clearance_mm: values.radial_clearance_mm,
        thrust_pad_cnt: values.thrust_pad_cnt,
        axial_clearance_mm: values.axial_clearance_mm,
        type_id: values.type_id,
    }
}

function editedDetails(item: CatalogItemBase, values: BearingFormValues): JsonObject {
    const existing = isRecord(item.details) ? item.details : {}
    const before: JsonObject = toDetails(toFormValues(item))
    const after = toDetails(values)
    const details = {...existing}
    const kindChanged = before.kind !== after.kind
    if (kindChanged) {
        for (const key of Object.keys(before)) {
            if (!Object.hasOwn(after, key)) delete details[key]
        }
    }
    for (const [key, value] of Object.entries(after)) {
        if (key === 'type_id' && value === before[key]) continue
        if (kindChanged || value !== before[key]) details[key] = value
    }
    return details
}

const slideAnalogGeometry = [
    'journal_pad_angle_deg',
    'journal_pad_width_mm',
    'journal_diameter_mm',
    'thrust_pad_angle_deg',
    'thrust_pad_width_mm',
    'thrust_diameter_mm',
] as const

type BearingCreation = {userDefined: boolean; example?: CatalogItemBase}

function createdDetails(values: BearingFormValues, {userDefined, example}: BearingCreation) {
    const details: JsonObject = {...toDetails(values), userDefined}
    const source = example?.details
    // При копировании сохраняем дополнительную геометрию для поиска аналогов.
    if (values.kind === 'slide' && source && isRecord(source) && source.kind === 'slide') {
        for (const key of slideAnalogGeometry) {
            const value = source[key]
            if (typeof value === 'number' || typeof value === 'string') details[key] = value
        }
    }
    return details
}

/** Задаёт происхождение при создании и сохраняет исходные свойства при редактировании. */
export function toDto(
    values: BearingFormValues,
    catalogId: number,
    parentId: number | null,
    source: {selected: CatalogItemBase} | BearingCreation,
): BearingDto {
    return {
        name: values.name.trim(),
        parent_id: parentId,
        catalog_id: catalogId,
        details:
            'selected' in source
                ? editedDetails(source.selected, values)
                : createdDetails(values, source),
    }
}
