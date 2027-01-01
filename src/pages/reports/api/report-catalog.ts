import {z} from 'zod'

import {reportDetailsSchema} from '@/entities/application-settings'
import {
    reportAppearance,
    reportProbability,
    reportBlocks,
    type ReportDraft,
} from '@/features/diagnosis-report'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

const profile = z.object({
    id: z.int().positive(),
    name: z.string().min(1),
    template: z.string().min(1),
    minPrb: reportProbability,
    blocks: reportBlocks.optional(),
    appearance: reportAppearance.nullish(),
    isOwner: z.boolean().optional(),
    minStrength: z.number(),
})
export type ReportProfile = z.infer<typeof profile>

const catalog = z.object({
    supportsAppearance: z.boolean().optional(),
    items: z.array(profile),
    details: z.preprocess((value) => {
        if (!value || typeof value !== 'object') return value
        return Object.fromEntries(Object.entries(value).map(([key, text]) => [key, text ?? '']))
    }, reportDetailsSchema),
})

/** Загружает доступные формы и исходные реквизиты из настроек сервера. */
export function getReportCatalog() {
    return diezApi.request(
        {iface: apiIfaces.report, method: apiMethods.getReportCatalog, data: {}},
        (value) => catalog.parse(value),
    )
}

/** Сохраняет независимую форму с новым идентификатором в общей базе. */
export function createReportTemplate(draft: ReportDraft) {
    return diezApi.request(
        {iface: apiIfaces.report, method: apiMethods.createReportTemplate, data: draft},
        (value) => {
            const saved = profile.parse(value)
            const design = draft.appearance
            if (design) {
                const actual = saved.appearance
                const logoFrom = design.logo || design.logoFrom ? saved.id : undefined
                if (
                    !actual ||
                    actual.header !== design.header.trim() ||
                    actual.footer !== design.footer.trim() ||
                    actual.pageNumbers !== design.pageNumbers ||
                    actual.repeatHeader !== design.repeatHeader ||
                    actual.logoSide !== design.logoSide ||
                    actual.logoSize !== design.logoSize ||
                    actual.logoFrom !== logoFrom
                ) {
                    throw new Error(
                        'Сервер не подтвердил оформление. Проверьте копию в каталоге перед повторным сохранением',
                    )
                }
            }
            return saved
        },
    )
}

const preview = z.object({
    total: z.int().nonnegative(),
    levels: z.record(
        reportProbability,
        z.object({
            minimumProbability: z.number().min(0).max(1),
            strengths: z.array(z.number()),
        }),
    ),
})

/** Получает данные для локального подсчёта без формирования PDF. */
export function getReportPreview(runId: number) {
    return diezApi.request(
        {
            iface: apiIfaces.report,
            method: apiMethods.getReportPreview,
            data: {diagnosisRunId: String(runId)},
        },
        (value) => preview.parse(value),
    )
}

/** Удаляет одну форму после проверки авторства и назначений на сервере. */
export function deleteReportTemplate(id: number) {
    return diezApi.request(
        {iface: apiIfaces.report, method: apiMethods.deleteReportTemplate, data: {id}},
        (value) => z.object({id: z.literal(id)}).parse(value),
    )
}
