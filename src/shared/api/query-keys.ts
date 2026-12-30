const diagnosisRunsRoot = ['home', 'diagnosis-run'] as const
const trendHistoryRoot = ['home', 'trend-history'] as const
const trendDefectsRoot = ['home', 'trend-defects'] as const
const displayedDiagnosisRoot = ['home', 'displayed-diagnosis'] as const
const latestDiagnosisRoot = ['home', 'latest-diagnosis'] as const
const diagnosisHistoryRoot = ['home', 'diagnosis-history'] as const
const catalogsRoot = ['catalogs'] as const
const concreteConfigurations = ['home', 'concrete-configuration'] as const
const aggregatePropertiesRoot = ['database', 'aggregate-properties'] as const
const standardsRoot = ['database', 'standard'] as const
const aggregates = ['database', 'aggregate'] as const
const referenceDefectCards = [...catalogsRoot, 'reference-defect-card-rules'] as const
const catalogItemLists = [...catalogsRoot, 'items-by-catalogs'] as const
const routeFunctionRecoveryRoot = ['routes-editor', 'function-edit-recovery'] as const
const acousticPeriodsRoot = ['home', 'acoustic-periods'] as const
const acousticRecordsRoot = ['home', 'acoustic-records'] as const
const acousticSeriesRoot = ['home', 'acoustic-series'] as const

export const queryKeys = {
    orders: {
        inspection: (placementId: number, from: string, to: string, zone: string) =>
            ['orders', 'inspection', placementId, from, to, zone] as const,
        inspectionPdf: (revision: string) => ['orders', 'inspectionPdf', revision] as const,
        repairList: (placementId: number) => ['orders', 'repairList', placementId] as const,
        repairListPdf: (revision: string) => ['orders', 'repairListPdf', revision] as const,
        jobs: (uid: number, runId: number) => ['orders', 'jobs', uid, runId] as const,
        save: (uid: number, runId: number) => ['orders', 'save', uid, runId] as const,
        preview: (uid: number, runId: number, probability: number, strength: number) =>
            ['orders', 'preview', uid, runId, probability, strength] as const,
        pdf: (uid: number, runId: number) => ['orders', 'pdf', uid, runId] as const,
    },
    prognosisSettings: ['settings', 'prognosis'],
    deleteReportTemplate: ['reports', 'delete'] as const,
    exportProtocol: ['reports', 'export'] as const,
    createReportTemplate: ['reports', 'create'] as const,
    reportPreviewRun: (uid: number, shown: number | undefined) =>
        ['reports', 'run', uid, shown] as const,
    reportPreview: (run: number | undefined) => ['reports', 'preview', run] as const,
    reportCatalog: (userId: number | undefined) => ['reports', 'catalog', userId] as const,
    analyzerRegistry: ['analyzers', 'registry'],
    applicationAnalyzers: ['analyzers', 'application-types'],
    journal: {
        all: (uid: number) => ['unit-journal', uid] as const,
        list: (uid: number, deleted: boolean, before?: string) =>
            ['unit-journal', uid, 'list', deleted, before] as const,
        history: (uid: number, id: string) => ['unit-journal', uid, 'history', id] as const,
        change: (uid: number) => ['unit-journal', uid, 'change'] as const,
    },
    home: {
        acousticPeriodsRoot,
        acousticRecordsRoot,
        acousticSeriesRoot,
        acousticDeletionCapabilities: ['home', 'acoustic-deletion-capabilities'] as const,
        acousticSpinFrequencyCapabilities: (session: number | null) =>
            ['home', 'acoustic-spin-frequency-capabilities', session] as const,
        acousticSpinFrequency: (
            session: number | null,
            source?: string,
            owner?: number | string,
            recordId?: number,
            pointNo?: number,
        ) =>
            ['home', 'acoustic-spin-frequency', source, owner, recordId, pointNo, session] as const,
        deleteAcousticRecords: ['home', 'delete-acoustic-records'] as const,
        spectrumPeakLegacyEquipment: (uid: number, pointNo: number, semanticSha256?: string) =>
            ['home', 'spectrum-peak-legacy-equipment', uid, pointNo, semanticSha256] as const,
        bearingHarmonicsConfiguration: (uid: number) =>
            ['home', 'bearing-harmonics-configuration', uid] as const,
        acousticPeriods: (uid: number | string, from: string, till: string) =>
            [...acousticPeriodsRoot, uid, from, till] as const,
        acousticRecordsForUnit: (uid: number | string) => [...acousticRecordsRoot, uid] as const,
        acousticSeriesForUnit: (uid: number | string) => [...acousticSeriesRoot, uid] as const,
        acousticPeriodsForUnit: (uid: number | string) => [...acousticPeriodsRoot, uid] as const,
        acousticRecords: (
            uid: number | string,
            ts: string,
            objectIdKnown: boolean,
            objectId: string | null,
        ) => [...acousticRecordsRoot, uid, ts, objectIdKnown, objectId] as const,
        acousticSeries: (uid: number | string, source: string, recordId: number) =>
            [...acousticSeriesRoot, uid, source, recordId] as const,
        trendLimits: (uid: number, routeId?: number) =>
            ['home', 'trend-limits', uid, routeId] as const,
        trendHistory: (uid: number, from: string, till: string) =>
            [...trendHistoryRoot, uid, from, till] as const,
        trendDefects: (uid: number, from: string, till: string) =>
            [...trendDefectsRoot, uid, from, till] as const,
        trendHistoryForUnit: (uid: number) => [...trendHistoryRoot, uid] as const,
        trendDefectsForUnit: (uid: number) => [...trendDefectsRoot, uid] as const,
        updateDiagnosisArchive: (uid: number) => ['home', 'update-diagnosis-archive', uid] as const,
        concreteConfigurations,
        concreteConfiguration: (uid: number) => [...concreteConfigurations, uid] as const,
        stateGraph: ['home', 'state-graph'],
        parameterTargets: ['home', 'parameter-targets'],
        diagnosisRoute: (uid: number, selected?: number | null) =>
            selected === undefined
                ? (['home', 'diagnosis-route', uid] as const)
                : (['home', 'diagnosis-route', uid, selected] as const),
        measurementDates: (uid: number, diagnosticRouteId: number | undefined, latest: boolean) =>
            ['home', 'measurement-dates', uid, diagnosticRouteId, latest] as const,
        runDiagnosis: (uid: number) => ['home', 'run-diagnosis', uid] as const,
        diagnosisLaunch: (uid: number) => ['home', 'diagnosis-launch', uid] as const,
        displayedDiagnosisRoot,
        displayedDiagnosis: (uid: number) => [...displayedDiagnosisRoot, uid] as const,
        prepareProtocol: (uid: number) => ['home', 'prepare-protocol', uid] as const,
        aggregateScheme: (uid: number) => ['home', 'aggregate-scheme', uid] as const,
        latestDiagnosis: (uid: number | null) => [...latestDiagnosisRoot, uid] as const,
        parameterActivity: (uid: number) =>
            [...concreteConfigurations, uid, 'parameter-activity'] as const,
        setParameterActivity: (uid: number) => ['home', 'set-parameter-activity', uid] as const,
        setParameterHighLimit: (uid: number) => ['home', 'set-parameter-high-limit', uid] as const,
        temporaryHighLimits: (uid: number) => ['home', 'temporary-high-limits', uid] as const,
        diagnosisHistoryRoot,
        diagnosisRunsRoot,
        trendHistoryRoot,
        latestDiagnosisRoot,
        diagnosisHistory: (uid: number) => [...diagnosisHistoryRoot, uid] as const,
        diagnosisRuns: (uid: number) => [...diagnosisRunsRoot, uid] as const,
        diagnosisRun: (uid: number, id: number | null) => [...diagnosisRunsRoot, uid, id] as const,
        archivedDiagnosis: (uid: number, id: number | null) =>
            [...diagnosisRunsRoot, uid, id, 'archive'] as const,
        vibrationMeasurements: (uid: number) => [...acousticPeriodsRoot, uid, 'vibration'] as const,
        diagnosisVibrationScale: (uid: number, id: number | null) =>
            ['home', 'diagnosis-vibration-scale', uid, id] as const,
    },
    etalons: ['etalons', 'list'],
    etalonCreationOptions: ['etalons', 'list', 'creation-options'],
    equipment: {
        /** Места размещения агрегатов из unitPlacement.getList. */
        placements: ['equipment', 'placements'],
        /** Рабочие агрегаты из unit.getList. */
        units: ['equipment', 'units'],
        moveUnit: ['equipment', 'move-unit'],
        moveTreeItem: ['equipment', 'move-tree-item'],
        legacyTreeState: (uid: number) => ['equipment', 'legacy-tree-state', uid] as const,
        schemeImages: (uid: number) => ['equipment', 'scheme-images', uid] as const,
        /** Дерево эталонов R13 с папками. */
        standards: ['equipment', 'standards'],
    },
    forecasts: {
        parameters: (uid: number, routeId: number, runId: number) =>
            [...diagnosisRunsRoot, uid, runId, 'forecast-parameters', routeId] as const,
        prognoseForValue: (uid: number) => ['forecasts', 'prognose-for-value', uid] as const,
        prognoseFailureDate: (uid: number) => ['forecasts', 'failure-date', uid] as const,
        trend: (uid: number) => ['forecasts', 'trend', uid] as const,
        blockRepairs: (uid: number) => ['forecasts', 'block-repairs', uid] as const,
        setBlockRepairs: (uid: number) => ['forecasts', 'set-block-repairs', uid] as const,
        prognoseForDate: (uid: number) => ['forecasts', 'prognose-for-date', uid] as const,
        progress: (uid: number, progressId?: string) =>
            ['forecasts', 'progress', uid, progressId] as const,
        cancel: (uid: number, progressId?: string) =>
            ['forecasts', 'cancel', uid, progressId] as const,
    },
    database: {
        aggregates,
        aggregatePropertiesRoot,
        standardsRoot,
        aggregate: (id: number) => [...aggregates, id] as const,
        previewEtalonFulcrumRemoval: (id: number, revision: number, fulcrums: string[]) =>
            ['database', 'preview-etalon-fulcrum-removal', id, revision, fulcrums] as const,
        previewShaftRemoval: (
            id: number,
            shafts: string[],
            fulcrums: string[],
            blocks: string[] = [],
        ) => [...aggregates, id, 'preview-shaft-removal', shafts, fulcrums, blocks] as const,
        aggregateProperties: (id: number) => [...aggregatePropertiesRoot, id] as const,
        aggregateTemplate: (id: number) => ['database', 'aggregate-template', id] as const,
        createMissingEtalon: (id: number) => ['database', 'create-missing-etalon', id] as const,
        etalonUpdateUnits: ['database', 'etalon-update-units'],
        etalonGroupPlacements: ['database', 'etalon-group-placements'],
        applyGroupEtalonUpdate: (id: number) =>
            ['database', 'apply-group-etalon-update', id] as const,
        etalonExchangeRoutes: (kind: 'unit' | 'etalon', id: number) =>
            ['database', 'etalon-exchange-routes', kind, id] as const,
        applyEtalonUpdate: (id: number) => ['database', 'apply-etalon-update', id] as const,
        applyFullEtalonAssignment: (id: number) =>
            ['database', 'apply-full-etalon-assignment', id] as const,
        updateAggregateProperties: ['database', 'update-aggregate-properties'],
        updateAggregate: ['database', 'update-aggregate'],
        updateStandard: ['database', 'update-standard'],
        standard: (nodeId: string) => [...standardsRoot, nodeId] as const,
        createAggregate: ['database', 'create-aggregate'],
        createPlacement: ['database', 'create-placement'],
        removePlacement: ['database', 'remove-placement'],
    },
    dataImport: {
        receptionCorrectionUnits: ['data-import', 'reception-correction-units'],
        std3300Connection: ['data-import', 'std3300-connection'],
        std500Connection: ['data-import', 'std500-connection'],
        std510Connection: ['data-import', 'std510-connection'],
        std510ReceptionCapabilities: ['data-import', 'std510-reception-capabilities'],
        stdFileReceptionCapabilities: ['data-import', 'std-file-reception-capabilities'],
        /** Возможности обмена для выбранного семейства. */
        capabilities: (family: string | null | undefined) =>
            ['data-import', 'capabilities', family] as const,
        /** Маршруты выбранного агрегата для приёма. */
        routes: (uid: number | null, targetDeviceTypeCode?: number) =>
            targetDeviceTypeCode === undefined
                ? (['data-import', 'routes', uid] as const)
                : (['data-import', 'routes', uid, targetDeviceTypeCode] as const),
        routeTypes: ['data-import', 'route-types'],
        /** Привязки выбранного прибора к маршрутам агрегата. */
        bindings: (
            family: string | null | undefined,
            deviceKey: string | null | undefined,
            uid: number | null,
        ) => ['data-import', 'bindings', family, deviceKey, uid] as const,
        acquire: ['data-import', 'acquire'],
        /** Каталог маршрутов Falcon хранится отдельно для каждого Hub и пути. */
        falconRoutes: (hubUid?: string, collectPath?: string) =>
            ['data-import', 'falcon-routes', hubUid, collectPath] as const,
        /** Страница измерений Falcon для принятого набора и выбранных агрегатов. */
        falconMeasurements: (receptionId: string, offset: number, selectedAggregates?: string[]) =>
            [
                'data-import',
                'falcon-measurements',
                receptionId,
                selectedAggregates ?? null,
                offset,
            ] as const,
        /** Маршрут нельзя записать повторно, пока не перечитан каталог Falcon. */
        falconWriteLock: (hubUid?: string, collectPath?: string) =>
            ['data-import', 'falcon-write-lock', hubUid, collectPath] as const,
        exchange: ['data-import', 'device-exchange'],
        exchangeCapabilities: (family: string | null) =>
            ['data-import', 'exchange-capabilities', family] as const,
        /** Запрет повторной записи после неподтверждённого результата для конкретного прибора. */
        writeLock: (family: string | null, deviceKey: string | null | undefined) =>
            ['data-import', 'write-lock', family, deviceKey] as const,
        bindingsRoot: ['data-import', 'bindings'],
    },
    routesEditor: {
        /** Измерительные или диагностические маршруты агрегата. */
        list: (uid: number | null, diagnostic: boolean) =>
            ['routes-editor', uid, diagnostic] as const,
        types: ['routes-editor', 'types'],
        /** Каналы выбранного агрегата. */
        channels: (uid: number | null) => ['routes-editor', 'channels', uid] as const,
        models: ['routes-editor', 'models'],
        /** Сверка пустого маршрута после неподтверждённой записи G1. */
        manualCreationRecovery: (uid: number, routeTypeId: number | undefined) =>
            ['routes-editor', 'manual-creation-recovery', uid, routeTypeId] as const,
        /** Конфигурация и имя агрегата для создания стандартного маршрута. */
        creationAggregate: (uid: number) => ['routes-editor', 'creation-aggregate', uid] as const,
        /** Поддержка генерации для выбранного семейства приборов. */
        synthesis: (family: string | null | undefined) =>
            ['routes-editor', 'synthesis', family] as const,
        std500Capabilities: ['routes-editor', 'std500-capabilities'],
        /** Проверка неподтверждённого формирования измерительного маршрута. */
        standardRecovery: (uid: number, routeId: number) =>
            [...routeFunctionRecoveryRoot, 'manual-standard', uid, routeId] as const,
        calculationCapabilities: (family: string | undefined) => [
            'routes-editor',
            'calculation-capabilities',
            family,
        ],
        diagnosticCapabilities: ['routes-editor', 'diagnostic-capabilities'],
        saveDiagnostic: (uid: number) => ['routes-editor', 'save-diagnostic', uid] as const,
        /** Реальные номера опор агрегата для формы добавления СТД-500. */
        std500Fulcrums: (uid: number) => ['routes-editor', 'std500-fulcrums', uid] as const,
        /** Сверка неподтверждённой замены маршрута из эталона. */
        etalonReplacementRecovery: (uid: number, routeId: number) =>
            [...routeFunctionRecoveryRoot, 'etalon-replacement', uid, routeId] as const,
        std500WorkingBaseUnits: ['routes-editor', 'std500-working-base-units'],
        std500WorkingBaseRecovery: (uid: number, routeId: number) =>
            [...routeFunctionRecoveryRoot, 'std500-working-base', uid, routeId] as const,
        /** Сверка неподтверждённой загрузки СТД-510 или Falcon из рабочей базы. */
        manualWorkingBaseRecovery: (uid: number, routeId: number) =>
            [...routeFunctionRecoveryRoot, 'manual-working-base', uid, routeId] as const,
        std500WorkingBaseRoutes: (uid: number | null) =>
            ['routes-editor', 'std500-working-base-routes', uid] as const,
        /** Сверка неподтверждённой коррекции типа СТД-3300. */
        std3300CorrectionRecovery: (uid: number, routeId: number) =>
            [...routeFunctionRecoveryRoot, 'std3300-correction', uid, routeId] as const,
        /** Предпросмотр смены типа функции СТД-3300. */
        std3300KindPreview: (
            uid: number,
            routeId: number,
            itemId?: number,
            kind?: string,
            mode?: string,
        ) => ['routes-editor', 'std3300-kind-preview', uid, routeId, itemId, kind, mode] as const,
        /** Сверка неподтверждённой смены типа функции СТД-3300. */
        std3300KindRecovery: (uid: number, routeId: number) =>
            [...routeFunctionRecoveryRoot, 'std3300-kind', uid, routeId] as const,
        /** Снимок скопированной опоры или направления СТД-3300 в текущей сессии. */
        std3300Clipboard: ['routes-editor', 'std3300-clipboard'],
        /** Незавершённая проверка записи вставки СТД-3300. */
        std3300PasteRecovery: (uid: number, routeId: number) =>
            [...routeFunctionRecoveryRoot, 'std3300-paste', uid, routeId] as const,
        /** Незавершённая проверка замены из рабочей базы. */
        std3300WorkingBaseRecovery: (uid: number, routeId: number) =>
            [...routeFunctionRecoveryRoot, 'std3300-working-base', uid, routeId] as const,
        std3300WorkingBaseSources: (uid: number) =>
            ['routes-editor', 'std3300-working-base-sources', uid] as const,
        std3300Native: {
            topologyCapabilities: ['routes-editor', 'std3300-native-topology-capabilities'],
            topologyRecovery: (uid: number, routeId: number) =>
                [...routeFunctionRecoveryRoot, 'std3300-native-topology', uid, routeId] as const,
            topologyRoute: (uid: number, routeId: number) =>
                ['routes-editor', 'std3300-native-topology', uid, routeId] as const,
            capabilities: ['routes-editor', 'std3300-native-capabilities'],
            route: (uid: number, routeId: number) =>
                ['routes-editor', 'std3300-native', uid, routeId] as const,
            recovery: (uid: number, routeId: number) =>
                [...routeFunctionRecoveryRoot, 'std3300-native', uid, routeId] as const,
        },
        routeFunctionRecoveryRoot,
        /** Сверка неподтверждённого преобразования маршрута под другой прибор. */
        fullDeleteRecovery: (uid: number, routeId: number) =>
            [...routeFunctionRecoveryRoot, 'full-delete', uid, routeId] as const,
        conversionRecovery: (uid: number, routeId: number) =>
            [...routeFunctionRecoveryRoot, 'conversion', uid, routeId] as const,
        /** Сверка неизвестного результата записи конкретного маршрута. */
        functionEditRecovery: (uid: number, routeId: number) =>
            [...routeFunctionRecoveryRoot, uid, routeId] as const,
        /** Буфер измерительных групп агрегата для выбранного семейства приборов. */
        measureGroupClipboard: (uid: number, device: number | null) =>
            ['routes-editor', 'measure-group-clipboard', uid, device] as const,
        /** Возможность заново сформировать состав измерительного маршрута СТД-3300. */
        std3300StandardCapabilities: ['routes-editor', 'std3300-standard-capabilities'],
        /** Сверка неподтверждённой записи измерительного маршрута СТД-3300 через v5. */
        std3300EditRecovery: (uid: number, routeId: number) =>
            [...routeFunctionRecoveryRoot, 'std3300', uid, routeId] as const,
        /** Блокировка повторного исправления идентичности до проверки результата. */
        identityRepairLock: (uid: number, routeId: number) =>
            ['routes-editor', 'identity-repair-lock', uid, routeId] as const,
    },
    catalogs: {
        createBearing: [...catalogsRoot, 'create-bearing'] as const,
        createBearingType: [...catalogsRoot, 'create-bearing-type'] as const,
        removeBearingFolder: [...catalogsRoot, 'remove-bearing-folder'] as const,
        removeBearing: [...catalogsRoot, 'remove-bearing'] as const,
        updateBearing: [...catalogsRoot, 'update-bearing'] as const,
        createBearingFolder: [...catalogsRoot, 'create-bearing-folder'] as const,
        renameBearingFirm: [...catalogsRoot, 'rename-bearing-firm'] as const,
        all: catalogsRoot,
        referenceDefectCapabilities: [...catalogsRoot, 'reference-defect-capabilities'] as const,
        referenceDefectLifecycle: [...catalogsRoot, 'reference-defect-lifecycle'] as const,
        referenceDefects: [...catalogsRoot, 'reference-defects'] as const,
        createReferenceDefect: [...catalogsRoot, 'create-reference-defect'] as const,
        deleteReferenceDefect: [...catalogsRoot, 'delete-reference-defect'] as const,
        referenceDefectEditPermission: (itemId: number, sourceId: number, sha?: string) =>
            [...catalogsRoot, 'reference-defect-edit-permission', itemId, sourceId, sha] as const,
        editReferenceDefect: [...catalogsRoot, 'edit-reference-defect'] as const,
        updateReferenceDefect: [...catalogsRoot, 'update-reference-defect'] as const,
        diagnosticParameterCapabilities: (userId: number | null) =>
            [...catalogsRoot, 'diagnostic-parameter-capabilities', userId] as const,
        saveDiagnosticParameter: [...catalogsRoot, 'save-diagnostic-parameter'] as const,
        saveRepairWork: [...catalogsRoot, 'save-repair-work'] as const,
        repairWorkCapabilities: (userId: number | null) =>
            [...catalogsRoot, 'repair-work-capabilities', userId] as const,
        referenceDefectCards,
        parameterRuleTargets: [...referenceDefectCards, 'parameter-rule-targets'] as const,
        processorChoices: [...referenceDefectCards, 'processor-choices'] as const,
        referenceDefectCardRules: (itemId: number) => [...referenceDefectCards, itemId] as const,
        /** Список всех каталогов (bearing, diag_state, diag_param, repair_task, unit_template). */
        list: [...catalogsRoot, 'list'],
        /**
         * Все категории всех каталогов. Параметр-метка нужен только для
         * читаемости ключа; фактически запрос один — фильтрация по
         * catalog_id выполняется в useCatalogsTree.
         */
        categories: (scope: string | number = 'all') => [...catalogsRoot, 'categories', scope],
        /** Подтверждённые категории подшипников, которых ещё нет в загруженном списке. */
        confirmedBearingCategories: [...catalogsRoot, 'confirmed-bearing-categories'],
        /** Элементы выбранных каталогов; идентификаторы упорядочены для общего кэша. */
        itemLists: catalogItemLists,
        itemsByCatalogs: (ids: number[]) =>
            [...catalogItemLists, [...ids].sort((a, b) => a - b)] as const,
        /** Плоские записи выбранного каталога (catalog_item_base). */
        itemBases: (catalogId: number | null) => [...catalogsRoot, 'itemBases', catalogId] as const,
    },
    operations: {
        processors: ['operations', 'processors'],
        assemblies: ['operations', 'assemblies'],
    },
} as const
