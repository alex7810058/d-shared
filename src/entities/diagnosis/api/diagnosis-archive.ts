import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import type {DiagnosisRun} from '../model/diagnosis'

export type ArchiveChange =
    | {action: 'comment'; comment: string}
    | {action: 'delete'}
    | {action: 'activity'; active: boolean}

/** Подтверждает принадлежность ответа тому же агрегату, маршруту и диагнозу. */
export async function changeDiagnosisArchive(
    uid: number,
    run: DiagnosisRun,
    change: ArchiveChange,
) {
    const {id: runId, diagnosticRouteId} = run
    if (![uid, runId, diagnosticRouteId].every((id) => Number.isSafeInteger(id) && Number(id) > 0))
        throw new Error('В архиве отсутствует идентификатор диагноза, маршрута или агрегата')
    return diezApi.request(
        {
            iface: apiIfaces.diaes,
            method: apiMethods.updateDiagnosisArchive,
            data: {uid, runId, diagnosticRouteId, ...change},
        },
        (value) => {
            const row = value as Record<string, unknown> | null
            if (
                !row ||
                row.uid !== uid ||
                row.runId !== runId ||
                row.diagnosticRouteId !== diagnosticRouteId ||
                (change.action === 'comment' && row.comment !== change.comment.trimEnd()) ||
                (change.action === 'delete' && row.deleted !== true) ||
                (change.action === 'activity' && row.active !== change.active)
            )
                throw new Error('Не удалось подтвердить изменение выбранного диагноза')
            return true
        },
    )
}
