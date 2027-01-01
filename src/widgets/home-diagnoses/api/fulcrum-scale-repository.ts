import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

export const fulcrumScaleRepository = {
    get: (uid: number, id: number) =>
        diezApi.request(
            {
                iface: apiIfaces.report,
                method: apiMethods.getDiagnosisReportData,
                data: {diagnosisRunId: id, historyDepth: 0, vibrationScaleOnly: true},
            },
            (data): Record<number, number> => {
                if (!data || typeof data !== 'object' || Array.isArray(data))
                    throw Error('Некорректный отчёт')
                const report = data as Record<string, unknown>
                const header =
                    report.header &&
                    typeof report.header === 'object' &&
                    !Array.isArray(report.header)
                        ? (report.header as Record<string, unknown>)
                        : null
                if (
                    header?.uid !== uid ||
                    String(header.diagnosisRunId) !== String(id) ||
                    !Array.isArray(report.vibration)
                )
                    throw Error('Отчёт не соответствует выбранному диагнозу')
                const result: Record<number, number> = {}
                const ambiguous = new Set<number>()
                for (const row of report.vibration) {
                    if (!row || typeof row !== 'object' || Array.isArray(row)) continue
                    const {ptNo, vMax} = row as Record<string, unknown>
                    if (
                        typeof ptNo !== 'number' ||
                        !Number.isSafeInteger(ptNo) ||
                        ptNo < 1 ||
                        typeof vMax !== 'number' ||
                        !Number.isFinite(vMax) ||
                        vMax <= 0 ||
                        ambiguous.has(ptNo)
                    )
                        continue
                    if (result[ptNo] !== undefined && result[ptNo] !== vMax) {
                        delete result[ptNo]
                        ambiguous.add(ptNo)
                    } else result[ptNo] = vMax
                }
                return result
            },
        ),
}
