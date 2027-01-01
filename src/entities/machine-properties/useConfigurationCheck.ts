import {useState} from 'react'
import {toast} from 'sonner'
import {z} from 'zod'

import {BlockFieldConflictError} from '@/entities/aggregate'
import {checkDiagnosisPlacement} from '@/entities/diagnosis/check-placement'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {useReadConfigurationDraft} from './ConfigurationDraft'
import {storedMachineId} from './utils'

const idField = z.union([z.string(), z.number()]).nullish()
const issue = z.object({
    code: z.string(),
    path: z.string(),
    detail: z.string(),
    blockId: idField,
    shaftId: idField,
    fulcrumId: idField,
    transmissionId: idField,
    supplementId: idField,
    bearingId: idField,
    defectId: idField,
    parameterId: idField,
    masterShaftNo: idField,
})
export type ConfigurationIssue = z.infer<typeof issue>
const schema = z.object({
    contractVersion: z.literal(2),
    blockId: z.string().optional(),
    status: z.enum(['valid', 'invalid', 'incomplete']),
    validationComplete: z.boolean(),
    issues: z.array(issue),
    warnings: z.array(issue),
    unchecked: z.array(z.string()),
})
const standardReport = schema.extend({
    contractVersion: z.literal(1),
    etalonId: z.int().positive(),
    revision: z.int().positive(),
    masterShaftNo: z.int().nullable().optional(),
    warnings: z.array(issue).default([]),
})
type Report = z.infer<typeof schema> | z.infer<typeof standardReport>

/** Запускает ручную строгую проверку на снимке формы, не запрашивая сохранение. */
export function useConfigurationCheck(
    id: number,
    loadDraft?: () => Promise<Record<string, unknown>> | Record<string, unknown>,
    masterShaftNo?: number | null,
    standardRevision?: number,
    blockId?: string,
    properties?: () => {name: string; unitid: string},
) {
    const readActive = useReadConfigurationDraft(id, standardRevision)
    const [result, setResult] = useState<Report & {draftChecked: boolean}>()
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const check = async () => {
        setBusy(true)
        setError('')
        setResult(undefined)
        try {
            const values = properties?.()
            const draft =
                (blockId === undefined ? readActive() : undefined) ?? (await loadDraft?.())
            const data = {
                strict: true,
                ...(draft && {
                    unit: {
                        ...draft,
                        ...(values && {...values, unitid: storedMachineId(values.unitid)}),
                    },
                }),
                ...(blockId !== undefined && {blockId}),
                ...(masterShaftNo !== undefined && {masterShaftNo}),
            }
            // TODO(№22, DEC-008) При возврате к коррекции учесть изменение foMax до проверки
            // блока в Legacy. Сейчас проверка только читает черновик.
            const report =
                standardRevision === undefined
                    ? await diezApi.request(
                          {
                              iface: apiIfaces.unit,
                              method: apiMethods.validateConfiguration,
                              data: draft ? data : {id, ...data},
                          },
                          (value) => schema.parse(value),
                      )
                    : await diezApi.request(
                          {
                              iface: apiIfaces.unit,
                              method: apiMethods.validateEtalonConfiguration,
                              data: {etalonId: id, expectedRevision: standardRevision, ...data},
                          },
                          (value) => standardReport.parse(value),
                      )
            if (report.blockId !== blockId) throw Error('Проверен другой блок.')
            if (report.contractVersion === 1) {
                if (
                    report.etalonId !== id ||
                    (masterShaftNo !== undefined && report.masterShaftNo !== masterShaftNo)
                )
                    throw Error('Проверены другие свойства эталона.')
                if (report.revision !== standardRevision) throw Error('ETALON_REVISION_CONFLICT')
            }
            if (standardRevision === undefined && blockId === undefined) {
                try {
                    for await (const warning of checkDiagnosisPlacement(id, draft)) {
                        if (warning.code === 'DIAGNOSIS_MARKER_UNCHECKED')
                            report.unchecked.push(warning.detail)
                        else report.warnings.push(warning)
                    }
                } catch {
                    report.unchecked.push(
                        'Не удалось проверить значки последнего диагноза на схемах агрегата.',
                    )
                }
            }
            setResult({...report, draftChecked: !!draft})
        } catch (failure) {
            const message =
                failure instanceof BlockFieldConflictError
                    ? failure.message
                    : failure instanceof Error &&
                        failure.message.includes('ETALON_REVISION_CONFLICT')
                      ? 'Эталон изменился. Проверка не выполнена. Правки остались в редакторе.'
                      : 'Не удалось проверить конфигурацию.'
            setError(message)
            toast.error(message)
        } finally {
            setBusy(false)
        }
    }
    return {result, busy, error, check, dismiss: () => setResult(undefined)}
}
