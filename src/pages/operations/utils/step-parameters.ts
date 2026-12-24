import type {AssemblyStep, ConfigurationBlocker} from '../model/assembly'
import type {ProcessorParameter, ProcessorRecord} from '../model/processor'

/** Пункт перечисления обработчика, поддерживаемый сервером. */
export interface EnumOption {
    value: string
    label?: string
    reasonCode?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function enumOptions(param: ProcessorParameter): EnumOption[] {
    return Array.isArray(param.options) ? (param.options as EnumOption[]) : []
}

function unsupportedEnumOptions(param: ProcessorParameter): EnumOption[] {
    return Array.isArray(param.unsupportedOptions)
        ? (param.unsupportedOptions as EnumOption[])
        : []
}

/** Читает значение параметра по ключу, поддерживая вложенные ключи вида `SpectrInfo.UpperFreq`. */
export function readParameterValue(parameters: Record<string, unknown>, key: string): unknown {
    const parts = key.split('.')
    let current: unknown = parameters
    for (const part of parts) {
        if (!isRecord(current)) return undefined
        current = current[part]
    }
    return current
}

/** Записывает значение параметра по ключу, создавая промежуточные объекты для вложенных ключей. */
export function writeParameterValue(
    parameters: Record<string, unknown>,
    key: string,
    value: unknown,
): void {
    const parts = key.split('.')
    const leaf = parts[parts.length - 1]
    if (leaf === undefined) return
    let current = parameters
    for (let index = 0; index < parts.length - 1; index += 1) {
        const part = parts[index]
        if (part === undefined) return
        const next = current[part]
        if (isRecord(next)) {
            current = next
        } else {
            const created: Record<string, unknown> = {}
            current[part] = created
            current = created
        }
    }
    current[leaf] = value
}

/** Глубокая копия параметров шага. */
export function cloneParameters(parameters: Record<string, unknown>): Record<string, unknown> {
    return JSON.parse(JSON.stringify(parameters)) as Record<string, unknown>
}

function clampNumber(value: number, param: ProcessorParameter): number {
    const bounds = param.legacyNumericInput
    let next = value
    if (typeof bounds?.min === 'number') next = Math.max(next, bounds.min)
    if (typeof bounds?.max === 'number') next = Math.min(next, bounds.max)
    if (param.type === 'integer') next = Math.round(next)
    return next
}

/**
 * Приводит значение параметра к типу и границам каталога.
 * Для перечислений сохраняет распознанное значение (включая неподдерживаемое),
 * чтобы не менять сохранённую сборку молча. Если значение не задано и параметр
 * требует явного выбора оператора, оставляет его пустым; иначе берёт
 * первый поддерживаемый вариант.
 */
export function normalizeParameterValue(param: ProcessorParameter, raw: unknown): unknown {
    if (param.type === 'boolean') return raw === true
    if (param.type === 'integer' || param.type === 'number') {
        const numeric = typeof raw === 'number' ? raw : Number(raw)
        if (!Number.isFinite(numeric)) return param.legacyNumericInput?.min ?? 0
        return clampNumber(numeric, param)
    }
    if (param.type === 'enum') {
        const known = [...enumOptions(param), ...unsupportedEnumOptions(param)]
        if (typeof raw === 'string' && known.some((option) => option.value === raw)) return raw
        if (param.requiresExplicitChoice === true) return null
        const first = enumOptions(param)[0]
        return first ? first.value : null
    }
    return raw ?? null
}

/**
 * Применяет правила `forceValue` каталога к значениям параметров.
 * Правила применяются в порядке массива; цепочки (правило B, зависящее от
 * результата правила A) не поддерживаются — каталог должен гарантировать,
 * что эффекты правил не пересекаются.
 */
export function applyFormRules(
    processor: ProcessorRecord,
    parameters: Record<string, unknown>,
): void {
    for (const rule of processor.formRules) {
        if (!isRecord(rule) || rule.kind !== 'forceValue') continue
        const when = rule.when
        const key = rule.key
        if (!isRecord(when) || typeof key !== 'string' || typeof when.key !== 'string') continue
        const current = readParameterValue(parameters, when.key)
        const allowed = Array.isArray(when.in) ? when.in : []
        if (allowed.includes(current)) writeParameterValue(parameters, key, rule.value)
    }
}

function conditionMatches(condition: unknown, parameters: Record<string, unknown>): boolean {
    if (!isRecord(condition) || typeof condition.key !== 'string') return true
    const value = readParameterValue(parameters, condition.key)
    if ('equals' in condition && condition.equals !== value) return false
    if ('notEquals' in condition && condition.notEquals === value) return false
    if (Array.isArray(condition.in) && !condition.in.includes(value)) return false
    return true
}

/** Виден ли параметр при текущих значениях (правило `visibleWhen`). */
export function isParameterVisible(
    param: ProcessorParameter,
    parameters: Record<string, unknown>,
): boolean {
    return conditionMatches(param.visibleWhen, parameters)
}

/** Доступен ли параметр для правки при текущих значениях (правило `enabledWhen`). */
export function isParameterEnabled(
    param: ProcessorParameter,
    parameters: Record<string, unknown>,
): boolean {
    return conditionMatches(param.enabledWhen, parameters)
}

/** Строит параметры нового шага по значениям формы каталога обработчика. */
export function buildDefaultParameters(processor: ProcessorRecord): Record<string, unknown> {
    const defaults: Record<string, unknown> = isRecord(processor.formDefaults)
        ? processor.formDefaults
        : {}
    const result: Record<string, unknown> = {}
    for (const param of processor.parameters) {
        const dot = param.key.indexOf('.')
        if (dot >= 0) {
            const group = param.key.slice(0, dot)
            const leaf = param.key.slice(dot + 1)
            const groupDefaults = defaults[group]
            const existing = result[group]
            const groupValue = isRecord(existing) ? existing : {}
            const groupSource = isRecord(groupDefaults) ? groupDefaults[leaf] : undefined
            groupValue[leaf] = normalizeParameterValue(param, groupSource ?? param.default)
            result[group] = groupValue
        } else {
            result[param.key] = normalizeParameterValue(param, defaults[param.key] ?? param.default)
        }
    }
    applyFormRules(processor, result)
    return result
}

/** Нормализует все параметры шага и применяет правила каталога. */
export function normalizeStepParameters(
    processor: ProcessorRecord,
    parameters: Record<string, unknown>,
): Record<string, unknown> {
    const result = cloneParameters(parameters)
    for (const param of processor.parameters) {
        writeParameterValue(
            result,
            param.key,
            normalizeParameterValue(param, readParameterValue(result, param.key)),
        )
    }
    applyFormRules(processor, result)
    return result
}

/** Вычисляет блокировки конфигурации для текущих шагов по правилам каталога. */
export function computeBlockers(
    steps: AssemblyStep[],
    processors: ProcessorRecord[],
): ConfigurationBlocker[] {
    const byId = new Map(processors.map((processor) => [processor.processorId, processor]))
    const blockers: ConfigurationBlocker[] = []
    steps.forEach((step, stepIndex) => {
        const processor = byId.get(step.processorId)
        if (!processor) return
        for (const param of processor.parameters) {
            if (param.type !== 'enum') continue
            const value = readParameterValue(step.parameters, param.key)
            if (enumOptions(param).some((option) => option.value === value)) continue
            const unsupported = unsupportedEnumOptions(param).find(
                (option) => option.value === value,
            )
            const reasonCode =
                value === null || value === undefined
                    ? 'DSP_ASSEMBLY_PARAMETER_NOT_CHOSEN'
                    : (unsupported?.reasonCode ?? 'DSP_ASSEMBLY_INVALID_PARAMETER_OPTION')
            blockers.push({
                stepIndex,
                processorId: step.processorId,
                key: param.key,
                value,
                reasonCode,
            })
        }
        for (const rule of processor.formRules) {
            if (!isRecord(rule) || rule.kind !== 'forceValue') continue
            const when = rule.when
            const key = rule.key
            if (!isRecord(when) || typeof key !== 'string' || typeof when.key !== 'string') continue
            const allowed = Array.isArray(when.in) ? when.in : []
            const current = readParameterValue(step.parameters, when.key)
            const actual = readParameterValue(step.parameters, key)
            if (allowed.includes(current) && actual !== rule.value) {
                blockers.push({
                    stepIndex,
                    processorId: step.processorId,
                    key,
                    value: actual,
                    reasonCode: 'DSP_ASSEMBLY_PARAMETER_RULE_VIOLATION',
                })
            }
        }
    })
    return blockers
}
