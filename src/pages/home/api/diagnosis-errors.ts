const blockerDescriptions: Record<string, string> = {
    DIAES_VIBRATION_RUNTIME_REFRESH_PENDING:
        'Сервер ещё не подтвердил обновление плана после установки параметров вибрации. Диагноз не запущен.',
    DIAES_VIBRATION_DAT1_CONFIGURATION_UNSUPPORTED:
        'Для импортированной конфигурации установка параметров вибрации недоступна.',
    DIAES_PROGNOSIS_SETTINGS_INVALID:
        'Проверьте вероятность, силу дефекта и интервалы в настройках прогноза.',
    DIAES_DIAGNOSTIC_ROUTE_NOT_FOUND_FOR_UNIT: 'Диагностический маршрут агрегата не найден',
    DIAES_DIAGNOSTIC_ROUTE_EMPTY: 'Диагностический маршрут пуст',
    DIAES_MEASURE_ROUTE_NOT_FOUND: 'Маршрут измерений не найден',
    DIAES_RUNTIME_HUB_UNAVAILABLE: 'Расчётный Hub недоступен',
    DIAES_RUNTIME_HUB_AMBIGUOUS: 'Доступно несколько расчётных Hub',
    DIAES_RUNTIME_ADMISSION_UNVERIFIED:
        'Не удалось подтвердить готовность расчётного сервера. Расчёт диагноза не запущен.',
    DIAES_REFERENCE_STATE_GRAPH_STALE:
        'Справочник неисправностей изменился. Дождитесь обновления правил на расчётном сервере.',
}

// NativeTargets.Require сообщает индекс искомой детали из DiagnosticLegacyTargetVariables.
// Это отказ при подготовке маршрута. К причинам уже сохранённого диагноза он не относится.
const requiredTargets: Record<string, string> = {
    0: 'подшипник',
    1: 'подшипник качения',
    2: 'подшипник скольжения',
    3: 'опора',
    4: 'вал',
    5: 'передача',
    6: 'зубчатое зацепление',
    7: 'муфта',
    9: 'рабочее колесо',
    13: 'ременная передача',
}

function targetProblem(message: string) {
    const target =
        /MODERN_RUNTIME_TARGET_UNRESOLVED: (?:DS|DP) \d+, point=([1-9]\d{0,2}), entry=(\d+), slot=\d+\b/.exec(
            message,
        )
    if (!target?.[2]) return
    const part = requiredTargets[target[2]]
    if (part)
        return `Для расчёта по опоре ${target[1]} требуется ${part}. Проверьте конфигурацию агрегата.`
}

const problems: [RegExp, string][] = [
    [/DIAES_VIBRATION_/, 'Не удалось установить параметры и состояния вибрации для опор агрегата.'],
    [
        /MODERN_RUNTIME_TARGET_UNRESOLVED/,
        'Не удалось найти объект диагностики в конфигурации агрегата.',
    ],
    [
        /MODERN_RUNTIME_TRANSMISSION_ELEMENTS_REQUIRED/,
        'Для диагностики не хватает данных об элементах передачи.',
    ],
    [
        /MODERN_RUNTIME_DS_FULCRUM_COUNT|MODERN_RUNTIME_WORKING_DS_FULCRUMS_UNVERIFIED/,
        'Не удалось подтвердить состав опор для правила диагностики.',
    ],
    [
        /MODERN_RUNTIME_DP_NOT_VERIFIED/,
        'Не удалось подтвердить диагностический параметр в справочнике.',
    ],
    [
        /DIAES_DSP_BEFORE_DIAGNOSIS_(WRITE_ACCESS_DENIED|WEB_AUTH_REQUIRED)/,
        'Нет доступа к сохранению обработанных измерений.',
    ],
    [
        /MODERN_RUNTIME_WORKING_DS_NOT_ASSIGNED/,
        'У агрегата нет диагностических состояний с доступными правилами. Проверьте назначения в конфигурации агрегата.',
    ],
    [
        /MISSING_PROCESSOR_CONFIRMATION_REQUIRED|DIAES_MANUAL_INPUT_INVALID/,
        'Конфигурация изменилась. Запустите диагностику заново.',
    ],
    [
        /BEARING_FULCRUM_CONFLICT/,
        'У подшипника указаны разные опоры. Проверьте конфигурацию агрегата.',
    ],
    [
        /BEARING_FULCRUM_(UNRESOLVED|MISSING)|MODERN_RUNTIME_BEARING_OWNER_UNKNOWN/,
        'Не удалось определить опору подшипника. Проверьте конфигурацию агрегата.',
    ],
    [
        /MODERN_RUNTIME_BEARING_CATALOG_STALE/,
        'Расчётный сервер не смог подтвердить актуальность данных. Проверьте справочник подшипников.',
    ],
    [
        /MODERN_RUNTIME_BEARING_KIND_UNKNOWN/,
        'Не удалось определить тип подшипника. Проверьте выбранную модель.',
    ],
    [/MODERN_UNIT_SOURCE_INCOMPLETE/, 'Для расчёта не хватает данных о конфигурации агрегата.'],
    [
        /DIAES_DIAGNOSTIC_UNIT_STALE/,
        'Расчётный сервер ещё не применил изменения настроек агрегата. Расчёт не запущен.',
    ],
    [/DIAES_RUNTIME_PLAN_NOT_ADMITTED/, 'Расчётный сервер не подготовил диагностический маршрут.'],
    [
        /DIAES_DIAGNOSIS_NOT_READY/,
        'Расчётный сервер не готов к диагностике по выбранному маршруту.',
    ],
]

/** Сообщение, подготовленное клиентом для оператора. */
export class DiagnosisError extends Error {}

export class DiagnosisCancelledError extends DiagnosisError {}

export class UnknownDiagnosisResultError extends DiagnosisError {
    readonly measurementRejected: boolean
    constructor(
        message = 'Результат сохранения неизвестен. Проверьте историю диагнозов перед повторным запуском.',
        cause?: unknown,
    ) {
        super(message, {cause})
        this.measurementRejected = cause instanceof Error && !!measurementProblem(cause.message)
    }
}

function measurementProblem(message: string) {
    if (message.includes('MODERN_ACOUSTIC_EMPTY_ENABLED_ARCHIVE'))
        return 'Нет данных для диагностирования за выбранное время.'
    if (message.includes('DIAGNOSTIC_MEAS27_OBJECT_SELECTION_REQUIRED'))
        return 'За выбранное время есть несколько объектов. Выбор объекта пока недоступен.'
    return ''
}

/** Показывает оператору причину отказа без служебных кодов и содержимого ответа Hub. */
export function diagnosisProblem(error: unknown, fallback: string) {
    if (error instanceof DiagnosisError) return error.message
    const message = error instanceof Error ? error.message : ''
    const reason = measurementProblem(message)
    // Вложенная причина не отменяет предупреждение о результате записи измерений.
    if (message.includes('DIAES_DSP_BEFORE_DIAGNOSIS_ACOUSTICS_COMMITTED_DIAGNOSIS_NOT_CONFIRMED'))
        return [
            'Обработанные измерения сохранены. Результат сохранения диагноза неизвестен.',
            reason,
            'Перед повторным запуском проверьте историю диагнозов.',
        ]
            .filter(Boolean)
            .join(' ')
    if (message.includes('DIAES_DSP_BEFORE_DIAGNOSIS_COMMIT_NOT_CONFIRMED'))
        return [
            'Сервер не подтвердил сохранение обработанных измерений.',
            reason,
            'Перед повторным запуском проверьте данные за выбранное время.',
        ]
            .filter(Boolean)
            .join(' ')
    if (reason) return reason
    if (message.includes('Hub-native DB acoustic storage resolution failed closed'))
        return 'Не найдено подходящих измерений для агрегата и выбранного времени или не удалось подтвердить их принадлежность. Диагноз не рассчитан.'
    for (const [code, text] of Object.entries(blockerDescriptions)) {
        if (message.includes(code)) return text
    }
    return (
        targetProblem(message) ??
        problems.find(([pattern]) => pattern.test(message))?.[1] ??
        fallback
    )
}
