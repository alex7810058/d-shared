/**
 * Типы сборок (DspType), определенные в C# коде (DSP.DspService.Dsp.DspType)
 */
export type DspType = 'Common' | 'Ordinary' | 'Phase' | 'Rounded' | 'Scalar' | 'Full'

/**
 * Базовые типы значений параметров
 */
export type ParameterValueType = 'number' | 'integer' | 'string' | 'boolean' | 'enum' | 'datetime'

/**
 * Настройки для числового поля ввода (NumericUpDown в WinForms)
 */
export interface LegacyNumericInput {
    max: number
    min: number
    increment: number
    decimalPlaces: number
}

/**
 * Условие показа или доступности параметра по значению другого параметра.
 * Соответствует правилам visibleWhen/enabledWhen каталога обработчиков.
 */
export interface ParameterCondition {
    key: string
    equals?: unknown
    notEquals?: unknown
    in?: unknown[]
}

/**
 * Пункт перечисления в описании параметра.
 */
export interface ParameterEnumOption {
    value: string
    label?: string
    legacyCode?: number
    reasonCode?: string
}

/**
 * Описание одного параметра обработчика
 */
export interface ProcessorParameter {
    key: string
    type: ParameterValueType
    label: string
    // Значение по умолчанию (может быть числом, строкой, булевым, null и т.д.)
    default: unknown
    required: boolean
    persisted: boolean
    // Опциональные настройки UI-контролов (наследие WinForms)
    legacyNumericInput?: LegacyNumericInput
    unit?: string
    suggestedValues?: number[]
    trueLabel?: string
    falseLabel?: string
    options?: ParameterEnumOption[]
    unsupportedOptions?: ParameterEnumOption[]
    visibleWhen?: ParameterCondition
    enabledWhen?: ParameterCondition
    requiresExplicitChoice?: boolean
    // Разрешаем любые другие динамические ключи, если они появятся
    [key: string]: unknown
}

/**
 * Информация об исходном файле C#
 */
export interface SourceFile {
    path: string
    sha256: string
}

/**
 * Статус выполнения/подключения обработчика
 */
export type ExecutionStatus = string

/**
 * Главная запись об обработчике (ProcessorRecord)
 */
export interface ProcessorRecord {
    // Уникальный идентификатор процессора, соответствующий имени класса в C# (например, "AmplFilter"). Используется для рефлексии, загрузки и создания экземпляра через DI-контейнер
    processorId: string
    // Отображаемое имя процессора на пользовательском интерфейсе. Соответствует свойству `ProcName` в C# (например, "Фильтрация по амплитуде")
    name: string
    // Категория или тип процессора. Соответствует enum `DspType` в C# (например, "Common", "Scalar", "Ordinary"). Определяет контекст применения и приоритет в цепочке обработки
    type: DspType
    // Дополнительные текстовые примечания или описание процессора (часто остается пустой строкой, если не задано разработчиком)
    notes: string
    // Числовое представление типа процессора (`DspType`). Используется для быстрой сортировки, фильтрации или группировки на стороне фронтенда (Common=0, Ordinary=1, Phase=2, Rounded=3, Scalar=4, Full=5)
    typeCode: number
    // Массив правил валидации или конфигурации поведения для UI-формы. Зарезервирован для динамической генерации форм и проверки введенных пользователем данных
    formRules: unknown[]
    // Индекс иконки процессора в общем спрайт-листе (`IconImages.png`). Используется UI-компонентами для отображения визуального значка рядом с именем процессора
    imageIndex: number
    // Массив объектов `ProcessorParameter`, описывающих настраиваемые параметры процессора (ключ, тип, метка, значения по умолчанию, ограничения). На основе этого массива фронтенд динамически строит форму настроек
    parameters: ProcessorParameter[]
    // Массив объектов `SourceFile`, содержащих относительные пути к исходным C#-файлам (.cs), реализующим данный процессор, и их SHA256-хэши. Полезно для отладки, контроля версий и проверки актуальности кода
    sourceFiles: SourceFile[]
    // Объект со значениями по умолчанию, специально подготовленными для инициализации UI-формы. Может отличаться от `legacyDefaults`, если требуется адаптация типов данных для фронтенда
    formDefaults: Record<string, unknown>
    // Имя сборки (DLL) или корневого пространства имен в C#, в котором реализован процессор (например, "DSP.Processors" или "DSP.AdditionalProcs")
    legacyModule: string
    // Массив имен полей, которые существуют только в модели данных фронтенда и не имеют прямого аналога, не сериализуются или не сохраняются в C#-бэкенде
    formOnlyFields: string[]
    // Объект с исходными значениями по умолчанию, извлеченными напрямую из C#-кода (например, из приватных констант вида `AmplLevelDefault = 0`)
    legacyDefaults: Record<string, unknown>
    // Текущий статус выполнения или подключения процессора в цепочке обработки (например, "NOT_CONNECTED", "RUNNING", "ERROR"). Помогает UI отображать состояние процесса и диагностировать ошибки
    executionStatus: ExecutionStatus
    // Флаг, указывающий, имеет ли процессор специализированное диалоговое окно (WinForms/WPF) для тонкой настройки параметров. Соответствует свойству `HasParametersDlg` в C#
    hasParametersDlg: boolean
    // Логический флаг, указывающий, поддерживает ли процессор непосредственное выполнение (обработку данных) в текущем контексте приложения
    executionSupported: boolean
    // Логический флаг, указывающий, поддерживает ли процессор изменение своей конфигурации (наличие настраиваемых параметров, которые можно сохранить)
    configurationSupported: boolean
}
