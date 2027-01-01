import type {Reason} from '../api/diagnosis-reasons'
import type {DiagnosisDefect} from '../model/diagnosis'
import {diagnosisInformation} from './diagnosis-information'

type Row = Record<string, unknown>
const row = (value: unknown): Row | null =>
    value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Row) : null
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)
const finite = (value: unknown): value is number =>
    typeof value === 'number' && Number.isFinite(value)

function combine(values: (boolean | null)[], and: boolean): boolean | null {
    if (!values.length) return true
    if (values.includes(!and)) return !and
    return values.includes(null) ? null : and
}

function defined(locator: Row): boolean | null | 'skip' {
    if (
        locator.isEnabled === false ||
        locator.locatorConfiguredEnabled === false ||
        locator.parameterRuntimeEnabled === false ||
        locator.parameterUseCount === 0
    )
        return 'skip'
    if (
        locator.isEnabled !== true ||
        locator.parameterRuntimeEnabled !== true ||
        !finite(locator.parameterUseCount)
    )
        return null
    if (locator.runtimeValue === -1 || locator.runtimeValue === -2) return false
    return typeof locator.isDefined === 'boolean' ? locator.isDefined : null
}

function describe(locator: Row, states: Row[], reasons: Map<Row, Reason[]>) {
    const point = locator.selectedFulcrumNo
    const name = text(locator.diagnosisParameterName) ?? text(locator.parameterProcessorName)
    const scope = finite(point) ? `На опоре ${point}` : 'По агрегату'
    const parameter = name ? `параметр «${name}»` : 'диагностический параметр'
    const matches =
        finite(locator.diagnosisParameterId) && finite(locator.selectedRouteItemId)
            ? states.filter(
                  (state) =>
                      state.diagnosisParameterId === locator.diagnosisParameterId &&
                      state.routeItemId === locator.selectedRouteItemId &&
                      (!finite(point) ||
                          !finite(state.locatorFulcrumNo) ||
                          state.locatorFulcrumNo === point),
              )
            : []
    const state =
        matches.length === 1 && matches[0]?.status !== 'Calculated' && matches[0]?.status !== 0
            ? matches[0]
            : undefined
    const saved = state && reasons.get(state)
    const reason = saved?.length
        ? diagnosisInformation(saved, false, [])
              .map((row) => row.title + '.')
              .join(' ')
        : 'Причина не указана в сохранённом результате.'
    return {
        message: `${scope} не рассчитан ${parameter}. ${reason}`,
        unexplained: !saved?.length && (!finite(point) || point < 1000),
    }
}

/** Возвращает достаточность по И/ИЛИ legacy и список всех нерассчитанных активных параметров. */
export function defectData(
    state: Row,
    states: Row[],
    reasons: Map<Row, Reason[]> = new Map(),
): Pick<DiagnosisDefect, 'hasEnoughData' | 'missingData'> & {unexplained: boolean} {
    const associations = state.associations
    // Пустой список не подтверждает наличие процессора ДС в старом результате.
    if (!Array.isArray(associations) || !associations.length)
        return {hasEnoughData: null, missingData: [], unexplained: false}
    const groups = associations.map((value) => {
        const association = row(value)
        if (!association || !Array.isArray(association.locators)) return {enough: null, missing: []}
        const entries = association.locators
            .map((value) => {
                const locator = row(value)
                return {locator, value: locator ? defined(locator) : null}
            })
            .filter((entry) => entry.value !== 'skip')
        const enough =
            !entries.length || association.relation === 'xor'
                ? true
                : association.relation === 'and' || association.relation === 'or'
                  ? combine(
                        entries.map((entry) => entry.value as boolean | null),
                        association.relation === 'and',
                    )
                  : null
        return {
            enough,
            missing: entries.flatMap(({locator, value}) =>
                locator && value === false ? [describe(locator, states, reasons)] : [],
            ),
        }
    })
    const hasEnoughData = combine(
        groups.map((group) => group.enough),
        true,
    )
    const missing = groups.flatMap((group) => group.missing)
    return {
        hasEnoughData,
        missingData: [...new Set(missing.map((entry) => entry.message))],
        unexplained: missing.some((entry) => entry.unexplained),
    }
}
