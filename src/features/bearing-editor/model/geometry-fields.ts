export const bearingRollingGeometryFields = [
    ['d_in_mm', 'Внутренний диаметр, мм'],
    ['d_out_mm', 'Внешний диаметр, мм'],
    ['d_roller_mm', 'Диаметр тел качения, мм'],
    ['contact_angle_deg', 'Угол с опорой, град'],
    ['rollers_cnt', 'Число тел качения, шт'],
] as const

export const bearingRollingCoefficientFields = [
    ['d_in_mm', 'Коэффициент внутреннего кольца'],
    ['d_out_mm', 'Коэффициент наружного кольца'],
    ['d_roller_mm', 'Коэффициент тел качения'],
    ['contact_angle_deg', 'Коэффициент сепаратора'],
] as const

/** Определяет поля зазоров в микрометрах. В именах полей старого контракта остался суффикс _mm. */
export function isClearance(key: string) {
    return key === 'radial_clearance_mm' || key === 'axial_clearance_mm'
}

const journalFields = [
    ['journal_pad_cnt', 'Число вкладышей, шт'],
    ['radial_clearance_mm', 'Радиальный зазор, мкм'],
] as const
const thrustFields = [
    ['thrust_pad_cnt', 'Число вкладышей, шт'],
    ['axial_clearance_mm', 'Осевой зазор, мкм'],
] as const
const commonFields = [['d_shaft_mm', 'Диаметр вала, мм']] as const

export const bearingSlideGeometryFields = [
    ...journalFields,
    ...thrustFields,
    ...commonFields,
] as const

export const bearingSlideGeometryGroups = [
    {title: 'Опорная часть', fields: journalFields},
    {title: 'Упорная часть', fields: thrustFields},
    {title: '', fields: commonFields},
] as const
