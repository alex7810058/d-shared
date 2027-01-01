/** Восстанавливает Fo по номеру опоры из строк SpinFreq, как CUnit::installFreqs. */
export function diagnosisSpinFrequencies(
    payload: Record<string, unknown>,
    run: Record<string, unknown>,
) {
    const rows =
        payload.legacyDParams ??
        payload.LegacyDParams ??
        payload.legacy_dparams ??
        run.legacyDParams
    const result: Record<number, number> = {}
    if (!Array.isArray(rows)) return result
    for (const raw of rows as unknown[]) {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue
        const row = raw as Record<string, unknown>
        if ((row.originalName ?? row.name ?? row.Name) !== 'SpinFreq') continue
        const point = row.pointNo ?? row.PointNo ?? row.ptNo ?? row.PtNo ?? row.pt_no
        const value = row.value ?? row.Value ?? row.dValue ?? row.DValue ?? row.d_value
        if (typeof point !== 'number' || !Number.isSafeInteger(point) || point < 1) continue
        if (typeof value === 'number' && Number.isFinite(value)) result[point] = value
    }
    return result
}
