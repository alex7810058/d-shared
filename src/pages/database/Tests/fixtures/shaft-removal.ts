/** Ответ проверки зависимостей без маршрутов и истории. */
export function removalPreview(id: number, masterShaftNo: number | null, data: unknown) {
    return {
        ...(data as object),
        id,
        contractVersion: 1,
        expectedSnapshot: 'b'.repeat(64),
        masterShaftNo,
        dependencies: {
            blockers: [],
            measureRouteItems: 0,
            diagnosisRouteItems: 0,
            vectors: 0,
            scalars: 0,
            savedMeasurements: 0,
            assignedMeasurements: 0,
            diagnosisHistory: 0,
            diagnosisRuns: 0,
            diagnosisDParams: 0,
            measurementSamples: 0,
        },
        databaseWritePerformed: false,
    }
}
