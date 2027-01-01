import {useMemo} from 'react'
import {z} from 'zod'
import {create} from 'zustand'
import {useShallow} from 'zustand/react/shallow'

import {appearanceSchema} from './appearance'

export const defaultHierarchy = {
    plant: 'Предприятие',
    house: 'Цех',
    unit: 'Агрегат',
    object: 'Объект',
}
export type HierarchyNames = typeof defaultHierarchy
export const defaultPrognosis = {minPrb: 0.7, maxStrength: 4, maxDepth: 30, maxInterval: 90}
export const prognosisSchema = z.object({
    minPrb: z.number().min(0).max(1),
    maxStrength: z.number().min(1).max(10),
    maxDepth: z.number().int().min(1).max(200),
    maxInterval: z.number().int().min(1).max(200),
})
export type PrognosisSettings = z.infer<typeof prognosisSchema>

export const hierarchySchema = z.object({
    plant: z.string(),
    house: z.string(),
    unit: z.string(),
    object: z.string(),
})

// В отличие от конфигурации прогноза, у порогов списка работ нет ограничений диапазона.
export const defaultRepairJobs = {auto: false, minPrb: 0.9, minStrength: 2}
export const repairJobsSchema = z.object({
    auto: z.boolean(),
    minPrb: z.number(),
    minStrength: z.number(),
})
export type RepairJobsSettings = z.infer<typeof repairJobsSchema>

/** Исходная форма из CReport::loadSettings до первого выбора на рабочем месте. */
export const initialReportId = 1

const reportField = z.string().max(255, 'Не более 255 символов')
export const reportDetailsSchema = z.object({
    userName: reportField,
    userPosition: reportField,
})
export type ReportDetails = z.infer<typeof reportDetailsSchema>

const profileSchema = z.object({
    reportDetails: reportDetailsSchema.partial().optional().catch(undefined),
    defaultReportId: z.int().positive().optional().catch(undefined),
    hierarchy: hierarchySchema.catch(defaultHierarchy),
    appearance: appearanceSchema.optional().catch(undefined),
    repairJobs: repairJobsSchema.optional().catch(undefined),
    // Изменённые числа замещают только одноимённые ключи стартового профиля Hub.
    prognosis: prognosisSchema.partial().optional().catch(undefined),
})
export type ApplicationSettings = z.infer<typeof profileSchema>
const defaults = profileSchema.parse({})

function storageKey(userId: number) {
    return `diez.workspace.${userId}.settings`
}

function storedProfile(userId: number): ApplicationSettings {
    const raw: unknown = JSON.parse(localStorage.getItem(storageKey(userId)) ?? '{}')
    return profileSchema.parse(raw)
}

/** Перед удалением учитываем и выбор, который мог измениться в другом окне. */
export function checkReportDeletion(userId: number, id: number) {
    let saved: ApplicationSettings
    try {
        saved = storedProfile(userId)
    } catch {
        throw new Error('Не удалось проверить сохранённый шаблон по умолчанию')
    }
    if (saved.defaultReportId === id || readApplicationSettings(userId).defaultReportId === id) {
        throw new Error('Сначала выберите другой шаблон по умолчанию')
    }
}

function loadProfile(userId: number): ApplicationSettings {
    try {
        return storedProfile(userId)
    } catch {
        return defaults
    }
}

const useProfiles = create<Record<number, ApplicationSettings>>(() => ({}))

/** Возвращает предпочтения рабочего места для указанного пользователя. */
export function readApplicationSettings(userId: number | undefined): ApplicationSettings {
    if (userId === undefined) return defaults
    return useProfiles.getState()[userId] ?? loadProfile(userId)
}

/** Применяет правки профиля и возвращает false, если они остались только в памяти. */
export function saveApplicationSettings(
    userId: number,
    patch: Partial<ApplicationSettings>,
): boolean {
    const profile = profileSchema.parse({...readApplicationSettings(userId), ...patch})
    let saved = true
    try {
        localStorage.setItem(storageKey(userId), JSON.stringify(profile))
    } catch {
        saved = false
    }
    useProfiles.setState({[userId]: profile})
    return saved
}

/** Подписывает экран на выбранные поля профиля, включая значения из локального хранилища. */
export function useApplicationSettings<T>(
    userId: number | undefined,
    select: (profile: ApplicationSettings) => T,
): T {
    const initial = useMemo(() => readApplicationSettings(userId), [userId])
    return useProfiles(
        useShallow((profiles) => {
            const profile = userId === undefined ? defaults : (profiles[userId] ?? initial)
            return select(profile)
        }),
    )
}

/** Возвращает подписи, которые записывает последовательность привязок Winads/OptCfgPage.cpp. */
export function hierarchyFromFields(
    current: HierarchyNames,
    fields: HierarchyNames,
): HierarchyNames {
    return {plant: fields.plant, house: fields.house, unit: fields.object, object: current.object}
}

/** Сохраняет только правки формы, не подменяя остальные значения профиля Hub. */
export function prognosisChanges(
    saved: Partial<PrognosisSettings> | undefined,
    initial: PrognosisSettings,
    edited: PrognosisSettings,
) {
    const result = {...saved}
    for (const key of Object.keys(defaultPrognosis) as (keyof PrognosisSettings)[]) {
        if (initial[key] !== edited[key]) result[key] = edited[key]
    }
    return Object.keys(result).length ? result : undefined
}
