import {z} from 'zod'

import {
    appearanceSchema,
    defaultAppearance,
    defaultPrognosis,
    defaultRepairJobs,
    repairJobsSchema,
    hierarchyFromFields,
    hierarchySchema,
    prognosisChanges,
    prognosisSchema,
    readApplicationSettings,
    resetAppearance,
    saveApplicationSettings,
    setInstallVibration,
} from '@/entities/application-settings'
import {forecastDaysSchema, readTrendPreferences, saveTrendPreferences} from '@/widgets/home-trends'

export const optionsSchema = z.object({
    installVibration: z.boolean(),
    appearance: appearanceSchema,
    repairJobs: repairJobsSchema,
    showSmoothed: z.boolean(),
    showForecast: z.boolean(),
    forecastDays: forecastDaysSchema,
    hierarchy: hierarchySchema,
    prognosis: prognosisSchema,
})
export type ApplicationOptions = z.infer<typeof optionsSchema>
export type OptionsInput = z.input<ReturnType<typeof optionsForProfile>>

// FPSPropertyListItem читает число через atof. Пустое поле и текст без числа дают ноль.
const jobThreshold = z.union([
    z.number(),
    z
        .string()
        .transform((text) => Number.parseFloat(text.replace(',', '.')) || 0)
        .pipe(z.number()),
])

// Храним текст незавершённого ввода между вкладками до подтверждения формы.
const numericInput = z.union([
    z.number(),
    z
        .string()
        .trim()
        .min(1)
        .transform((text) => Number(text.replace(',', '.'))),
])

/** Значение из INI за пределами диапазона можно оставить, но заново ввести нельзя. */
export function optionsForProfile(initial: ApplicationOptions) {
    const {minPrb, maxStrength, maxDepth, maxInterval} = initial.prognosis
    return optionsSchema.extend({
        forecastDays: numericInput.pipe(forecastDaysSchema),
        repairJobs: repairJobsSchema.extend({minPrb: jobThreshold, minStrength: jobThreshold}),
        prognosis: z.object({
            minPrb: numericInput.pipe(prognosisSchema.shape.minPrb.or(z.literal(minPrb))),
            maxStrength: numericInput.pipe(
                prognosisSchema.shape.maxStrength.or(z.literal(maxStrength)),
            ),
            maxDepth: numericInput.pipe(prognosisSchema.shape.maxDepth.or(z.literal(maxDepth))),
            maxInterval: numericInput.pipe(
                prognosisSchema.shape.maxInterval.or(z.literal(maxInterval)),
            ),
        }),
    })
}

/** Собирает поля страницы из профиля Hub, локальных правок и текущего сеанса. */
export function readOptions(
    userId: number,
    installVibration: boolean,
    server = defaultPrognosis,
): ApplicationOptions {
    const settings = readApplicationSettings(userId)
    const {showSmoothed, showForecast, forecastDays} = readTrendPreferences(userId)
    return {
        installVibration,
        appearance: {...(settings.appearance ?? defaultAppearance)},
        showSmoothed,
        showForecast,
        forecastDays,
        repairJobs: {...(settings.repairJobs ?? defaultRepairJobs)},
        hierarchy: {...settings.hierarchy, object: settings.hierarchy.unit},
        prognosis: {...server, ...settings.prognosis},
    }
}

export const storageWarning =
    'Не удалось сохранить все настройки. Несохранённые изменения действуют до перезапуска ДИЭС.'

function saveTrendView(
    userId: number,
    {
        showSmoothed,
        showForecast,
        forecastDays,
    }: Pick<ApplicationOptions, 'showSmoothed' | 'showForecast' | 'forecastDays'>,
) {
    const trends = readTrendPreferences(userId)
    return saveTrendPreferences(
        userId,
        showSmoothed === trends.showSmoothed &&
            showForecast === trends.showForecast &&
            forecastDays === trends.forecastDays
            ? undefined
            : {...trends, showSmoothed, showForecast, forecastDays},
    )
}

/** Сбрасывает только параметры вкладки «Вид», не затрагивая выбор рядов и период тренда. */
export function resetView(userId: number) {
    const profileSaved = saveApplicationSettings(userId, {
        appearance: resetAppearance,
        repairJobs: defaultRepairJobs,
    })
    const resetTrends = {showSmoothed: false, showForecast: false, forecastDays: 10}
    const trendsSaved = saveTrendView(userId, resetTrends)
    return {
        appearance: resetAppearance,
        ...resetTrends,
        repairJobs: {...defaultRepairJobs},
        saved: profileSaved && trendsSaved,
    }
}

/** Применяет подтверждённые изменения к текущему оператору. При отмене вызов не нужен. */
export function applyOptions(
    userId: number,
    sessionId: symbol,
    initial: ApplicationOptions,
    next: ApplicationOptions,
) {
    const current = readApplicationSettings(userId)
    const prognosis = prognosisChanges(current.prognosis, initial.prognosis, next.prognosis)
    // Сброс уже мог изменить действующие значения после открытия страницы.
    const active = current.appearance ?? defaultAppearance
    const changedAppearance = Object.entries(next.appearance).some(
        ([key, value]) => active[key as keyof typeof active] !== value,
    )
    const jobs = current.repairJobs ?? defaultRepairJobs
    const changedJobs =
        jobs.auto !== next.repairJobs.auto ||
        jobs.minPrb !== next.repairJobs.minPrb ||
        jobs.minStrength !== next.repairJobs.minStrength
    const profileSaved = saveApplicationSettings(userId, {
        ...(changedJobs ? {repairJobs: next.repairJobs} : {}),
        hierarchy: hierarchyFromFields(current.hierarchy, next.hierarchy),
        prognosis,
        ...(changedAppearance ? {appearance: next.appearance} : {}),
    })
    setInstallVibration(sessionId, next.installVibration)
    const trendsSaved = saveTrendView(userId, next)
    return profileSaved && trendsSaved
}
