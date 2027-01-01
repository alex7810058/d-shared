import type {CatalogItemBase} from '@/entities/catalog'
import type {JsonObject} from '@/shared/api'

/** Вид подшипника. */
export type BearingKind = 'rolling' | 'slide'

/** Выбранная в дереве модель и имя её фирмы для подстановки параметров. */
export type BearingPrefillSource = {item: CatalogItemBase; firmName: string}

/** Поля подшипника качения. Все числа — строки, как в input. */
export type RollingDetails = {
    kind: 'rolling'
    d_in_mm: string
    d_out_mm: string
    d_roller_mm: string
    rollers_cnt: string
    contact_angle_deg: string
    type_id: string | null
}

/** Поля подшипника скольжения. */
export type SlideDetails = {
    kind: 'slide'
    d_shaft_mm: string
    journal_pad_cnt: string
    radial_clearance_mm: string
    thrust_pad_cnt: string
    axial_clearance_mm: string
    type_id: string | null
}

export type BearingDetails = RollingDetails | SlideDetails

/** Значения формы: имя + общие поля + поля выбранного вида. */
export type BearingFormValues = {
    name: string
    firmId: string
    kind: BearingKind
    d_in_mm: string
    d_out_mm: string
    d_roller_mm: string
    rollers_cnt: string
    contact_angle_deg: string
    d_shaft_mm: string
    journal_pad_cnt: string
    radial_clearance_mm: string
    thrust_pad_cnt: string
    axial_clearance_mm: string
    type_id: string | null
}

/** DTO для создания/обновления в catalog_item. */
export type BearingDto = {
    name: string
    parent_id: number | null
    catalog_id: number
    details: JsonObject
}

/** Режим формы: создание или редактирование выбранного элемента. */
export type BearingFormMode = 'create' | 'edit'

/** Контекст, который страница передаёт форме. */
export type BearingFormContext = {
    catalogId: number | null
    /** Выбранный подшипник или null — режим создания. */
    selected: CatalogItemBase | null
    /** Фирма, к которой привязать новый подшипник. */
    parentId: number | null
}
