export const wireRoute = {
    id: 8,
    uid: 12,
    routeTypeId: 17,
    name: 'Основной',
    routeContractVersion: 5,
    deviceSnapshot: null,
    items: [
        {
            id: 81,
            enabled: true,
            sortOrder: 0,
            tagAddr: 'Unit 12 Ch 1',
            measurementConfig: {
                standard: {
                    fulcrumNo: 1,
                    direction: 'Vert',
                    inputKind: 'Signal',
                    mode: 'Ordinary',
                    units: 'м/с²',
                    deviceType: 'FALCON',
                    unitChannelNo: 1,
                    upperFreq: 1000,
                    size: 16384,
                    avgCount: 1,
                    filterFreq: 0,
                    extension: {preserve: [1, 'x']},
                },
            },
        },
    ],
}
