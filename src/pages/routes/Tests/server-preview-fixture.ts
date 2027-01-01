import type {JsonObject} from '../model/types'

/** Ответ серверного генератора для двух опор; метка отличает его от клиентских шаблонов. */
export function serverPreviewResponse(route: JsonObject, fulcrumNumbers = [1, 3]) {
    const groups = [
        ['Horz', 'Ordinary', 2],
        ['Horz', 'Rounded', 2],
        ['Vert', 'Ordinary', 1],
        ['Vert', 'Rounded', 1],
        ['Axial', 'Ordinary', 4],
    ] as const
    const items = fulcrumNumbers.flatMap((fulcrumNo, supportIndex) =>
        groups.map(([direction, mode, legacyDirectionField], index) => ({
            id: -(supportIndex * 5 + index + 1),
            enabled: true,
            sortOrder: supportIndex * 5 + index,
            tagAddr: `STD500 F${String(fulcrumNo).padStart(2, '0')} ${direction} ${mode}`,
            measurementConfig: {
                standard: {
                    fulcrumNo,
                    direction,
                    mode,
                    inputKind: 'Signal',
                    units: 'Speed',
                    deviceType: 'STD500',
                    upperFreq: 1000,
                    size: 8192,
                    avgCount: 1,
                    filterFreq: 12.5,
                    scale: null,
                    unitChannelNo: null,
                    signalValueType: null,
                    synchronization: null,
                    input: 'PlugAndPlay',
                    legacyDirectionField,
                    legacyModeField: mode === 'Ordinary' ? 1 : 2,
                    legacyScaleField: 39,
                    legacyInputField: 8,
                    legacyGainField: 1,
                    legacySynchField: 0,
                    legacyAggregateIdentity: '2',
                    comment: 'Сформировано сервером',
                },
            },
        })),
    )
    return {
        measureRoute: {...route, items},
        warnings: [],
        cleared: false,
        saveMethod: 'std500RouteSaveRequest',
        saveRouteContractVersion: 1,
        deviceWritePerformed: false,
        routeSemanticSha256: 'test-sha',
    }
}
