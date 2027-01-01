import {schemeElements, type AggregateConfiguration} from '@/entities/aggregate'
import {
    currentSchemeTarget,
    snapshotSchemeTarget,
} from '@/entities/diagnosis/utils/current-scheme-target'

import type {
    ConcreteConfiguration,
    ParameterTarget,
    StateGraph,
} from '../api/diagnosis-targets-repository'
import type {Diagnosis, DiagnosisParameter} from '../model/diagnosis'

const targetEntries: Record<number, number> = {
    155: 0,
    156: 1,
    157: 2,
    167: 3,
    168: 4,
    162: 5,
    163: 6,
    164: 7,
    158: 8,
    159: 9,
    160: 10,
    161: 11,
    170: 12,
    165: 13,
}

function targetNumber(entry: number | undefined, number: number) {
    return entry === 3 || entry === 4 || entry === 12 ? 0 : number
}

/** У современного снимка все известные смещения отрицательны. */
export function isModernDiagnosis(blocks: Diagnosis['blocks']) {
    let found = false
    for (const block of blocks) {
        for (const {source} of block.defects) {
            if (!source) continue
            if (source.offset >= 0) return false
            found = true
        }
    }
    return found
}

/** Сверяет экземпляр состояния и правило, затем ищет область соответствующей текущей детали. */
export function resolveDiagnosisTargets(
    blocks: Diagnosis['blocks'],
    config: ConcreteConfiguration | undefined,
    graph: StateGraph,
    unit: AggregateConfiguration,
): Diagnosis['blocks'] {
    return blocks.map((block) => ({
        ...block,
        defects: block.defects.map((defect) => {
            const source = defect.source
            if (!source) return defect
            const rules = graph.states.filter((s) => s.sourceId === source.referenceStateId)
            const rule = rules.length === 1 ? rules[0] : undefined
            if (source.offset < 0) {
                const schemeTarget =
                    defect.id && rule
                        ? snapshotSchemeTarget(
                              unit,
                              defect.fulcrumIds?.[0],
                              targetEntries[rule.targetClassId],
                              defect.targetNumber || rule.targetNumber,
                          )
                        : undefined
                return {...defect, schemeTarget}
            }
            if (!config) return defect
            const states = config.diagnosticStates.filter(
                (s) =>
                    s.offset === source.offset &&
                    s.stateName === source.stateName &&
                    s.processorName === source.processorName,
            )
            const state = states.length === 1 ? states[0] : undefined
            let schemeTarget
            if (
                state?.physicalFulcrumResolutionComplete &&
                rule &&
                state.physicalFulcrumNos.length
            ) {
                const targets = config.targetObjects.filter(
                    (t) =>
                        t.pointNo === state.physicalFulcrumNos[0] &&
                        t.targetEntryNo === targetEntries[rule.targetClassId] &&
                        t.targetNo ===
                            targetNumber(
                                targetEntries[rule.targetClassId],
                                state.elementNumber || rule.targetNumber,
                            ),
                )
                if (targets.length === 1)
                    schemeTarget = currentSchemeTarget(targets[0]!, config, unit)
            }
            return {...defect, schemeTarget}
        }),
    }))
}

/** Определяет собственную цель параметра; место измерения и цель дефекта её не подменяют. */
export function resolveParameterTargets(
    parameters: DiagnosisParameter[],
    config: ConcreteConfiguration | undefined,
    catalog: ParameterTarget[],
    unit: AggregateConfiguration,
): DiagnosisParameter[] {
    const fulcrums = schemeElements(unit, 'fulcrum')
    return parameters.map((parameter) => {
        const source = parameter.source
        if (!source) return parameter
        const supports = source.fulcrumId ? fulcrums.filter((f) => f.id === source.fulcrumId) : []
        const pointNo = source.fulcrumId
            ? supports.length === 1
                ? Number(supports[0]?.number)
                : undefined
            : source.pointNo
        const rules = catalog.filter((r) => r.name === source.processorName)
        if (!config) {
            const entry = rules.length === 1 ? rules[0]!.entry : undefined
            const current = snapshotSchemeTarget(unit, source.fulcrumId, entry, source.targetNo)
            return {
                ...parameter,
                schemeTarget: entry != null && entry >= 3 ? current : undefined,
                // У параметра блока нет собственной области на схеме опоры.
                targetUnresolved:
                    entry === 12
                        ? supports.length !== 1 ||
                          unit.blocks.filter((b) => b.id === supports[0]?.block).length !== 1
                        : !current,
            }
        }
        const targets =
            rules.length === 1
                ? config.targetObjects.filter(
                      (t) =>
                          t.pointNo === pointNo &&
                          t.targetEntryNo === rules[0]!.entry &&
                          t.targetNo === targetNumber(rules[0]!.entry, source.targetNo),
                  )
                : []
        // Подшипник размещён на опоре, но его параметры не являются параметрами самой опоры.
        const target = targets.length === 1 ? targets[0] : undefined
        const current = target ? currentSchemeTarget(target, config, unit) : undefined
        const schemeTarget = target && target.targetEntryNo >= 3 ? current : undefined
        return {
            ...parameter,
            schemeTarget,
            targetUnresolved: !target || (!current && target.targetEntryNo !== 12),
        }
    })
}
