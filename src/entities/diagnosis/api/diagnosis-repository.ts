import {z} from 'zod'

import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import type {Diagnosis, DiagnosisParameter, DiagnosisRun} from '../model/diagnosis'
import {DiagnosisResultUnavailableError} from '../model/diagnosis'
import {defectData} from '../utils/defect-data'
import {diagnosisInformation} from '../utils/diagnosis-information'
import {archivedSchemeReadings} from './archived-scheme-readings'
import {readDiagnosisPages} from './diagnosis-pages'
import {diagnosisReasons} from './diagnosis-reasons'
import {diagnosisGroups} from './diagnosis-snapshot'
import {diagnosisSpinFrequencies} from './diagnosis-spin-frequencies'
import {forecastStateRow, readForecastRun} from './forecast-run'
import {bindParameterPoints} from './parameter-points'

function record(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : null
}
function number(value: unknown): number | null {
    return typeof value === 'number' && Number.isFinite(value) ? value : null
}
function text(value: unknown): string | null {
    return typeof value === 'string' && value.trim() ? value : null
}
function jsonField(value: unknown): unknown {
    if (typeof value !== 'string') return value
    try {
        return JSON.parse(value)
    } catch {
        throw new Error('Некорректный результат диагноза')
    }
}
function sameParameter(item: Record<string, unknown>, state: Record<string, unknown>) {
    return (
        item.selectedRouteItemId === state.routeItemId &&
        (item.diagnosisParameterId == null ||
            item.diagnosisParameterId === state.diagnosisParameterId) &&
        (state.locatorFulcrumNo == null || item.selectedFulcrumNo === state.locatorFulcrumNo) &&
        (state.locatorTargetNo == null || item.selectedTargetNo === state.locatorTargetNo) &&
        (state.processorName == null || item.parameterProcessorName === state.processorName)
    )
}
function parameter(
    value: unknown,
    states: Record<string, unknown>[],
    dparams: Record<string, unknown>[],
    block: string,
    fulcrums: Diagnosis['fulcrums'],
): DiagnosisParameter | null {
    const item = record(value)
    if (!item) return null
    const name = text(item.diagnosisParameterName) ?? text(item.parameterProcessorName)
    if (!name) return null
    const target = number(item.selectedTargetNo)
    const point = number(item.selectedFulcrumNo)
    const useCount = number(item.parameterUseCount)
    // В старом архиве счётчика ссылок может не быть. Номер цели служит только для поиска.
    const location =
        point === null
            ? ''
            : useCount !== null && Number.isSafeInteger(useCount) && useCount >= 0
              ? `${point} - ${useCount}`
              : String(point)
    const routeId = number(item.selectedRouteItemId)
    const matches = routeId === null ? [] : states.filter((state) => sameParameter(item, state))
    const state = matches.length === 1 ? matches[0] : undefined
    const limits = record(state?.effectiveLimits)
    const referenceParameterId =
        number(item.referenceParameterId) ?? number(limits?.referenceParameterId)
    const points = fulcrums?.filter((point) => point.pointNo === item.selectedFulcrumNo)
    const working = text(item.workingFulcrumId)
    const owner = points?.length === 1 ? points[0] : undefined
    const fulcrumId = working ?? owner?.id
    const ambiguous =
        fulcrums &&
        (!owner ||
            owner.id !== fulcrumId ||
            fulcrums.some((point) => point.id === fulcrumId && point.pointNo !== owner.pointNo))
    const candidates = dparams.filter(
        (d) =>
            d.name === name &&
            d.pointNo === item.selectedFulcrumNo &&
            d.targetNo === item.selectedTargetNo &&
            d.blockName === block,
    )
    const archiveInfo = candidates.length === 1 ? text(candidates[0]?.calcInfo) : null
    const runtimeStatus = state?.status ?? item.runtimeStatus
    const runtimeState = state?.state ?? item.runtimeState
    const enabled =
        item.isEnabled === false || item.locatorConfiguredEnabled === false
            ? false
            : item.isEnabled === true && item.locatorConfiguredEnabled === true
              ? true
              : null
    return {
        name: location ? `${name} ${location}` : name,
        source:
            !ambiguous &&
            text(item.parameterProcessorName) &&
            Number.isSafeInteger(item.selectedFulcrumNo) &&
            Number(item.selectedFulcrumNo) > 0 &&
            target !== null &&
            Number.isSafeInteger(target) &&
            target >= 0
                ? {
                      processorName: String(item.parameterProcessorName),
                      pointNo: Number(item.selectedFulcrumNo),
                      targetNo: target,
                      ...(fulcrumId ? {fulcrumId} : {}),
                      ...(referenceParameterId !== null ? {referenceParameterId} : {}),
                  }
                : undefined,
        ...(typeof item.locatorConfiguredEnabled === 'boolean'
            ? {locatorConfiguredEnabled: item.locatorConfiguredEnabled}
            : {}),
        fulcrumNumber: ambiguous ? null : point,
        info: text(state?.legacyCalculationInfo) ?? archiveInfo ?? text(state?.comment),
        value:
            runtimeStatus === 'Calculated' ? number(state ? state.value : item.runtimeValue) : null,
        low: number(limits?.loLimit) ?? number(item.parameterLoLimit),
        high: number(limits?.hiLimit) ?? number(item.parameterHiLimit),
        enabled,
        state:
            runtimeStatus !== 'Calculated'
                ? 'unknown'
                : runtimeState === 'High'
                  ? 'critical'
                  : runtimeState === 'Medium' || runtimeState === 'Low'
                    ? 'warning'
                    : runtimeState === 'None'
                      ? 'normal'
                      : 'unknown',
    }
}

/** Проверяет ответ истории и строит представление только из сохранённого результата. */
export function parseDiagnosisHistory(
    data: unknown,
    uid: number,
    kind: 'diagnosis' | 'forecast' = 'diagnosis',
): Diagnosis | null {
    if (!Array.isArray(data)) throw new Error('Некорректная история диагнозов')
    if (!data.length) return null
    const run = record(data[0])
    if (!run || run.uid !== uid || !text(run.date) || Number.isNaN(Date.parse(String(run.date))))
        throw new Error('Некорректная запись диагноза')
    if (kind === 'diagnosis' && run.isForecast === true)
        throw new Error('Вместо последнего диагноза получен прогноз')
    const payload = record(record(run.technical)?.resultPayload)
    if (!payload || !Array.isArray(payload.legacyStates))
        throw new DiagnosisResultUnavailableError()
    if (run.isForecast !== true && record(payload.dateForecast)?.status === 'Predicted')
        throw new Error('Вместо диагноза получен прогноз')
    const archives = Array.isArray(payload.legacyDiagnosisArchiveStates)
        ? payload.legacyDiagnosisArchiveStates.map(record).filter((x) => x !== null)
        : []
    const states = Array.isArray(payload.states)
        ? payload.states.map(record).filter((x) => x !== null)
        : []
    const trace = record(payload.calculationTrace)
    const allDisabled =
        states.length === 0 &&
        (number(trace?.parameterTotalCount) ?? 0) > 0 &&
        trace?.parameterEnabledCount === 0
    const archiveParameters = payload.legacyDParams ?? run.legacyDParams
    const dparams = Array.isArray(archiveParameters)
        ? archiveParameters.map(record).filter((x) => x !== null)
        : []
    const metadata = record(record(run.technical)?.protocolMetadata)
    // Как в diagnosisObjectSql, сравниваем строковые ключи. «05» и «5» — разные объекты.
    const key = metadata?.objectId ?? metadata?.ObjectId
    const objectId = typeof key === 'string' || Number.isSafeInteger(key) ? String(key) : undefined
    const savedRecommendations = metadata?.repairRecommendations
    const recommendations = Array.isArray(savedRecommendations)
        ? savedRecommendations.map(record)
        : []
    const blocks: Diagnosis['blocks'] = []
    const groups = diagnosisGroups(payload.configurationSnapshot, blocks)
    const reasons = diagnosisReasons(payload.missingSummary, states, groups)
    const summary = record(payload.summary)
    const thresholds = record(record(payload.legacyDiagnosisAggregate)?.thresholds)
    const none = number(thresholds?.probabilityNone)
    const low = number(thresholds?.probabilityLow)
    const high = number(thresholds?.probabilityHigh)
    const validThresholds =
        none !== null &&
        low !== null &&
        high !== null &&
        none >= 0 &&
        none <= low &&
        low <= high &&
        high <= 1
    let unexplainedLocator = false
    const counts = [
        ['stateMissingCount', 1, 'MissingData'],
        ['stateManualCount', 2, 'ManualInputRequired'],
        ['stateUnsupportedCount', 3, 'Unsupported'],
        ['stateUnresolvedCount', 4, 'UnresolvedRouteItem'],
    ] as const
    let partial =
        !Array.isArray(payload.legacyDiagnosisArchiveStates) ||
        [
            'inputMissingCount',
            'inputManualCount',
            'inputUnsupportedCount',
            'inputUnresolvedCount',
            ...counts.map(([key]) => key),
        ].some((key) => (number(summary?.[key]) ?? 0) > 0)
    for (const value of payload.legacyStates) {
        const item = record(run.isForecast ? forecastStateRow(value) : value)
        const name = text(item?.diagnosisStateName)
        if (!item || !name || number(item.diagnosisStateId) === null) {
            partial = true
            continue
        }
        const matches = archives.filter((x) => x.diagnosisStateId === item.diagnosisStateId)
        const matchingOrder = matches.filter(
            (x) => x.diagnosisArchiveOrder === item.diagnosisArchiveOrder,
        )
        const archive =
            matchingOrder.length === 1 ? matchingOrder[0] : matches.length === 1 ? matches[0] : null
        if (!archive) partial = true
        const offset = number(item.configuredStateOffset) ?? number(archive?.configuredStateOffset)
        const blockName = text(
            archive?.diagnosisStateBlockName ??
                archive?.DiagnosisStateBlockName ??
                archive?.blockName ??
                archive?.BlockName,
        )
        const {block, identity} = groups.defectAt(offset, blockName)
        const parameters: DiagnosisParameter[] = []
        if (!Array.isArray(item.associations)) partial = true
        for (const association of Array.isArray(item.associations) ? item.associations : []) {
            const locators = record(association)?.locators
            if (!Array.isArray(locators)) {
                partial = true
                continue
            }
            for (const locator of locators) {
                const parsed = parameter(locator, states, dparams, block.name, groups.fulcrums)
                if (parsed) parameters.push(parsed)
                else partial = true
            }
        }
        const repairRecommendations = recommendations.flatMap((row) => {
            const code = text(row?.code),
                label = text(row?.name)
            return code &&
                label &&
                row?.diagnosisStateId === item.diagnosisStateId &&
                (row?.diagnosisArchiveOrder ?? null) === (item.diagnosisArchiveOrder ?? null)
                ? [{code, name: label}]
                : []
        })
        const {unexplained, ...data} = allDisabled
            ? {hasEnoughData: false, missingData: [], unexplained: false}
            : defectData(item, states, reasons.byState)
        unexplainedLocator ||= unexplained
        block.defects.push({
            name,
            ...identity,
            ...(repairRecommendations.length ? {repairRecommendations} : {}),
            source:
                Number.isSafeInteger(item.configuredStateOffset) &&
                (Number(item.configuredStateOffset) >= 0 || identity.id) &&
                text(item.configuredStateName) &&
                text(item.serializedStateProcessorName) &&
                Number.isSafeInteger(item.referenceStateProcessorId) &&
                Number(item.referenceStateProcessorId) > 0
                    ? {
                          offset: Number(item.configuredStateOffset),
                          stateName: String(item.configuredStateName),
                          processorName: String(item.serializedStateProcessorName),
                          referenceStateId: Number(item.referenceStateProcessorId),
                      }
                    : undefined,
            ...data,
            probabilityLevel:
                allDisabled ||
                !validThresholds ||
                number(item.probability) === null ||
                number(item.probability)! < 0 ||
                number(item.probability)! > 100
                    ? null
                    : number(item.probability)! <= none * 100
                      ? 0
                      : number(item.probability)! <= low * 100
                        ? 1
                        : number(item.probability)! <= high * 100
                          ? 2
                          : 3,
            strengthLevel: allDisabled
                ? null
                : item.strengthState === 'None'
                  ? 0
                  : item.strengthState === 'Low'
                    ? 1
                    : item.strengthState === 'Medium'
                      ? 2
                      : item.strengthState === 'High'
                        ? 3
                        : null,
            status:
                allDisabled || !Array.isArray(item.associations) || item.associations.length === 0
                    ? 'no-data'
                    : item.strengthState === 'High'
                      ? 'emergency'
                      : item.strengthState === 'Medium' || item.strengthState === 'Low'
                        ? 'warning'
                        : item.strengthState === 'None'
                          ? 'satisfactory'
                          : 'no-data',
            probability: number(item.probability),
            strength: number(item.strength),
            parameters,
        })
    }
    const locators = payload.legacyStates.flatMap((value: unknown) => {
        const associations = record(value)?.associations
        return (Array.isArray(associations) ? associations : []).flatMap((a: unknown) => {
            const rows = record(a)?.locators
            return Array.isArray(rows) ? rows.map(record).filter((x) => x !== null) : []
        })
    })
    const allParameters = states.flatMap((state) => {
        const matches = locators.filter((item) => sameParameter(item, state))
        const locator = matches[0]
        const counts = new Set(
            matches.map((item) => item.parameterUseCount).filter((count) => count != null),
        )
        const parsed = parameter(
            {
                ...locator,
                parameterUseCount:
                    state.parameterUseCount ?? (counts.size === 1 ? [...counts][0] : null),
                diagnosisParameterName:
                    state.diagnosisParameterName ??
                    state.processorName ??
                    locator?.diagnosisParameterName,
                parameterProcessorName: state.processorName ?? locator?.parameterProcessorName,
                selectedFulcrumNo: state.locatorFulcrumNo ?? locator?.selectedFulcrumNo,
                selectedTargetNo: state.locatorTargetNo ?? locator?.selectedTargetNo,
                selectedRouteItemId: state.routeItemId,
                diagnosisParameterId: state.diagnosisParameterId,
                runtimeStatus: state.status,
                runtimeState: state.state,
                runtimeValue: state.value,
                parameterLoLimit: record(state.effectiveLimits)?.loLimit,
                parameterHiLimit: record(state.effectiveLimits)?.hiLimit,
            },
            [state],
            dparams,
            text(state.blockName) ?? '',
            groups.fulcrums,
        )
        return parsed ? [parsed] : []
    })
    const parameterCoverage = allParameters.length ? 'all' : 'linked-only'
    // В states нет выключенных ДП. Возвращаем их по связям даже при частичном расчёте,
    // один раз на физический экземпляр, независимо от числа использующих его правил.
    const parameterKey = (p: DiagnosisParameter) =>
        p.source
            ? JSON.stringify([p.source.processorName, p.source.pointNo, p.source.targetNo])
            : JSON.stringify([p.name, p.fulcrumNumber, p.low, p.high, p.value])
    const seen = new Set(allParameters.map(parameterKey))
    for (const block of blocks)
        for (const defect of block.defects)
            for (const p of defect.parameters) {
                const key = parameterKey(p)
                if (!seen.has(key)) {
                    seen.add(key)
                    allParameters.push(p)
                }
            }
    const directions = {
        'В.Виброскорость': 'В',
        'Г.Виброскорость': 'Г',
        'О.Виброскорость': 'О',
        'R1.Виброскорость': 'В',
        'R2.Виброскорость': 'Г',
    } as const
    const vibrations: NonNullable<Diagnosis['vibrations']> = states.flatMap((state) => {
        const name = text(state.processorName) ?? text(state.diagnosisParameterName)
        const direction = name ? directions[name as keyof typeof directions] : undefined
        const fulcrumNumber = number(state.locatorFulcrumNo)
        if (
            !direction ||
            fulcrumNumber === null ||
            !Number.isSafeInteger(fulcrumNumber) ||
            fulcrumNumber < 1
        )
            return []
        return [
            {
                fulcrumNumber,
                direction,
                value: state.status === 'Calculated' ? number(state.value) : null,
            },
        ]
    })
    // Имена и причины берём из сохранённого обследования, даже если справочник уже изменился.
    if (Array.isArray(payload.missingProcessors)) {
        for (const row of payload.missingProcessors) {
            const entry = record(row),
                name = text(entry?.name),
                blockName = text(entry?.blockName)
            if (!name || !blockName) {
                partial = true
                continue
            }
            const block = groups.blockFor(text(entry?.blockId), blockName)
            const id = text(entry?.id),
                order = number(entry?.order)
            block.defects.push({
                name,
                ...(block.id && id && order !== null ? {id, order} : {}),
                disabled: true,
                status: 'no-data',
                parameters: [],
                strength: null,
                probability: null,
            })
        }
    }
    const ordered = groups.orderedBlocks(
        kind === 'diagnosis' ? metadata?.diagnosisBlockNames : undefined,
    )
    const incompleteHistory =
        reasons.legacy &&
        (unexplainedLocator ||
            (!states.length && partial) ||
            counts.some(
                ([key, code, name]) =>
                    (number(summary?.[key]) ?? 0) >
                    states.filter((s) => s.status === code || s.status === name).length,
            ))
    const information = diagnosisInformation(
        reasons.entries,
        !allDisabled && (reasons.unknown || incompleteHistory),
        ordered,
    )
    if (allDisabled) {
        information.push({
            title:
                text(payload.comment) ??
                'Состояние агрегата не оценено. Все диагностические параметры отключены.',
            params: [],
            comment: null,
        })
    }
    return {
        date: String(run.date),
        ...(objectId ? {objectId} : {}),
        ...(typeof run.comment === 'string' ? {comment: run.comment} : {}),
        ...(groups.fulcrums ? {fulcrums: groups.fulcrums} : {}),
        spinFrequencies: diagnosisSpinFrequencies(payload, run),
        vibrations,
        parameters: allParameters,
        parameterCoverage,
        blocks: ordered,
        partial: partial || groups.incomplete,
        information,
    }
}

const vibrationMeasurements = z
    .array(
        z.object({
            date: z.iso.datetime({precision: 6}),
            runId: z.int().positive().nullable(),
        }),
    )
    .max(3)
    .refine((rows) =>
        rows.every(
            ({date, runId}, i) =>
                (i === 0 || date < rows[i - 1]!.date) &&
                (runId === null || rows.findIndex((row) => row.runId === runId) === i),
        ),
    )

export const diagnosisRepository = {
    getVibrationMeasurements: (uid: number) =>
        diezApi.request(
            {iface: apiIfaces.diaes, method: apiMethods.getVibrationMeasurements, data: {uid}},
            (data) =>
                z.object({uid: z.literal(uid), measurements: vibrationMeasurements}).parse(data)
                    .measurements,
        ),
    getHistory: (uid: number, date?: string, diagnosticRouteId?: number, signal?: AbortSignal) => {
        const load = (cursor: {afterDate?: string; afterRunId?: number}, limit: number) =>
            diezApi.request(
                {
                    iface: apiIfaces.diaes,
                    method: apiMethods.getDiagnosisHistory,
                    data: {
                        uid,
                        limit,
                        ...cursor,
                        latestFirst: true,
                        includeStates: false,
                        ...(date ? {from: date, till: date, latestDiagnosisOnly: true} : {}),
                        ...(diagnosticRouteId === undefined ? {} : {diagnosticRouteId}),
                    },
                },
                (data): DiagnosisRun[] => {
                    if (!Array.isArray(data)) throw new Error('Некорректная история диагнозов')
                    return data.map((value) => {
                        const run = record(value)
                        if (
                            !run ||
                            run.uid !== uid ||
                            (diagnosticRouteId !== undefined &&
                                run.diagnosticRouteId !== diagnosticRouteId) ||
                            !Number.isSafeInteger(run.id) ||
                            Number(run.id) <= 0 ||
                            !text(run.date) ||
                            Number.isNaN(Date.parse(String(run.date)))
                        )
                            throw new Error('Некорректная запись истории')
                        return {
                            id: Number(run.id),
                            date: String(run.date),
                            ...(typeof run.active === 'boolean' ? {active: run.active} : {}),
                            ...(run.isForecast === true ? {isForecast: true} : {}),
                            ...(Number.isSafeInteger(run.diagnosticRouteId)
                                ? {diagnosticRouteId: Number(run.diagnosticRouteId)}
                                : {}),
                            ...(typeof run.comment === 'string' ? {comment: run.comment} : {}),
                        }
                    })
                },
            )
        return date
            ? load({}, 1).then((rows) => rows.filter((row) => !row.isForecast))
            : readDiagnosisPages(500, load, signal)
    },
    getById: (uid: number, run: DiagnosisRun): Promise<Diagnosis> => {
        if (
            !Number.isSafeInteger(uid) ||
            uid <= 0 ||
            !Number.isSafeInteger(run.id) ||
            run.id <= 0 ||
            !Number.isFinite(Date.parse(run.date))
        )
            throw new Error('Некорректный выбор диагноза')
        if (run.isForecast) {
            return readForecastRun(uid, run).then((rows) => {
                const result = parseDiagnosisHistory(rows, uid, 'forecast')
                if (!result) throw new Error('Выбранный прогноз не найден')
                return {...result, runId: run.id}
            })
        }
        return diezApi
            .request(
                {
                    iface: apiIfaces.diagnosisRun,
                    method: apiMethods.getList,
                    where: `id = ${run.id}`,
                    fields: ['id', 'uid', 'ts', 'comment', 'result_payload', 'protocol_metadata'],
                },
                (data) => {
                    if (!Array.isArray(data)) throw new Error('Некорректная история диагнозов')
                    const exact = data
                        .map(record)
                        .find((item) => String(item?.id) === String(run.id) && item?.uid === uid)
                    if (!exact) throw new Error('Выбранный диагноз не найден')
                    // Общий getList отдаёт время через JS Date. Для окна спектров сохраняем
                    // микросекунды из истории, только если они относятся к той же миллисекунде.
                    const precise =
                        typeof exact.ts === 'string' &&
                        Date.parse(exact.ts) === Date.parse(run.date) &&
                        /\.\d{4}/.test(run.date) &&
                        !/\.\d{4}/.test(exact.ts)
                    const payload = jsonField(exact.result_payload)
                    const result = parseDiagnosisHistory(
                        [
                            {
                                uid,
                                date: precise ? run.date : exact.ts,
                                comment: exact.comment,
                                technical: {
                                    resultPayload: payload,
                                    protocolMetadata: jsonField(exact.protocol_metadata),
                                },
                            },
                        ],
                        uid,
                    )
                    if (!result) throw new Error('Выбранный диагноз не найден')
                    return {diagnosis: {...result, runId: run.id}, payload}
                },
            )
            .then(({diagnosis, payload}) => archivedSchemeReadings(uid, run.id, diagnosis, payload))
    },
    getLatest: async (uid: number) => {
        if (!Number.isSafeInteger(uid) || uid <= 0)
            throw new Error('Некорректный идентификатор агрегата')
        try {
            return await diezApi.request(
                {
                    iface: apiIfaces.hub,
                    method: apiMethods.queryDiagnosticRuns,
                    data: {
                        uid,
                        limit: 1,
                        latestFirst: true,
                        latestDiagnosisOnly: true,
                        prognosisHistoryOnly: true,
                    },
                },
                (data) => {
                    if (!Array.isArray(data)) throw new Error('Некорректная история диагнозов')
                    if (!data.length) return null
                    const row = record(data[0])
                    const id = Number(row?.id)
                    if (
                        !row ||
                        row.uid !== uid ||
                        row.isForecast === true ||
                        !Number.isSafeInteger(id) ||
                        id <= 0 ||
                        !Array.isArray(row.legacyStates) ||
                        !Array.isArray(row.legacyDiagnosisArchiveStates)
                    )
                        throw new Error('Компактный результат недоступен')
                    const result = parseDiagnosisHistory(
                        [
                            {
                                uid,
                                date: row.ts,
                                comment: row.comment,
                                technical: {
                                    protocolMetadata: {
                                        repairRecommendations: row.repairRecommendations,
                                        diagnosisBlockNames: row.diagnosisBlockNames,
                                    },
                                    resultPayload: {
                                        configurationSnapshot: row.configurationSnapshot,
                                        legacyStates: row.legacyStates,
                                        missingProcessors: row.missingProcessors,
                                        legacyDiagnosisArchiveStates:
                                            row.legacyDiagnosisArchiveStates,
                                        summary: row.summary,
                                    },
                                },
                            },
                        ],
                        uid,
                    )
                    if (!result) throw new Error('Компактный результат недоступен')
                    // До чтения полной записи ещё неизвестно, менялись ли номера опор.
                    return {...bindParameterPoints(result, () => null), runId: id}
                },
            )
        } catch {
            return diezApi.request(
                {
                    iface: apiIfaces.diaes,
                    method: apiMethods.getDiagnosisHistory,
                    data: {
                        uid,
                        limit: 1,
                        latestFirst: true,
                        latestDiagnosisOnly: true,
                        includeStates: false,
                        includeTechnical: true,
                    },
                },
                (data) => {
                    const result = parseDiagnosisHistory(data, uid)
                    if (!result) return null
                    const id = Number(record(Array.isArray(data) ? data[0] : null)?.id)
                    const safe = bindParameterPoints(result, () => null)
                    return Number.isSafeInteger(id) && id > 0 ? {...safe, runId: id} : safe
                },
            )
        }
    },
}
