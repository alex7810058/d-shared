import type {EtalonCard} from '@/entities/etalon'

/** Карточка R13 с пустым составом, такую возвращает сервер при первом создании. */
export function etalonFixture(properties: Record<string, unknown> = {}, revision = 1): EtalonCard {
    return {
        etalonId: 20,
        sourceUnitId: null,
        revision,
        contractVersion: 1,
        name: 'Насос',
        archived: false,
        parentCategoryId: 10,
        databaseWritePerformed: false,
        snapshot: {
            version: 1,
            properties: {
                masterShaftNo: 1,
                reportId: -1,
                isVertical: false,
                templateName: 'Насос',
                unitid: '',
                name: '',
                monitoring: false,
                maxInspectIntervalDays: 100,
                ...properties,
            },
            configuration: {
                blocks: [],
                shafts: [],
                bearings: [],
                fulcrums: [],
                transmissions: [],
                supplements: [],
            },
            defects: [],
            images: {functional: '', cinematic: ''},
            markup: null,
        },
    }
}
