import {toast} from 'sonner'
import {z} from 'zod'

import {configurationIssueText} from '@/entities/machine-properties'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

const issue = z.object({code: z.string(), path: z.string(), detail: z.string()})

/** Показывает ошибки обычной проверки уже вставленной копии. Сама вставка завершена. */
export async function checkCopy(id: number, revision?: number, isCurrent = () => true) {
    const standard = revision !== undefined
    try {
        const report = await diezApi.request(
            {
                iface: apiIfaces.unit,
                method: standard
                    ? apiMethods.validateEtalonConfiguration
                    : apiMethods.validateConfiguration,
                data: standard
                    ? {etalonId: id, expectedRevision: revision, strict: false}
                    : {id, strict: false},
            },
            (value) =>
                z
                    .object({
                        contractVersion: z.literal(standard ? 1 : 2),
                        ...(standard && {etalonId: z.literal(id), revision: z.literal(revision)}),
                        issues: z.array(issue),
                    })
                    .parse(value),
            {isCurrent},
        )
        if (isCurrent() && report.issues.length)
            toast.warning('Ошибки в конфигурации копии', {
                description: report.issues.map(configurationIssueText).join(' '),
            })
    } catch {
        if (isCurrent()) toast.warning('Копия создана. Не удалось проверить её конфигурацию.')
    }
}
