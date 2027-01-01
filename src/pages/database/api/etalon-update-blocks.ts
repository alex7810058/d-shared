import type {
    EtalonBlockDecision,
    EtalonConfiguration,
    EtalonUpdateInput,
    EtalonUpdateResponse,
    NestedEtalonChoices,
} from '../model/etalon-update'

/** Считает реальные блоки рабочего агрегата и эталона. */
export function getEtalonBlockCounts(etalon: EtalonConfiguration, unit: EtalonConfiguration) {
    const count = (config: EtalonConfiguration) =>
        config.blocks.filter(({id}) => id !== '__fp__').length
    return {etalonCount: count(etalon), unitCount: count(unit)}
}

/** Формирует общее решение о блоках для выбранных стадий. */
export function getEtalonBlockStageOptions(
    mask: number,
    blockDecision?: EtalonBlockDecision,
    choices: NestedEtalonChoices = {},
) {
    const hasChoices = Object.keys(choices).length > 0 && blockDecision !== 'IDCANCEL'
    return {
        ...(mask & 6 && (blockDecision || (mask & 4 && hasChoices))
            ? {cfgDs: {blockDecision, nestedDecisions: mask & 4 && hasChoices ? choices : {}}}
            : {}),
        ...(mask & 1 && (blockDecision || hasChoices)
            ? {picture: {blockDecision, nestedDecisions: hasChoices ? choices : {}}}
            : {}),
    }
}

/** Проверяет, что остановка сохранила только допустимые ранние изменения. */
export function etalonBlockPlanMatches(
    input: EtalonUpdateInput,
    preview: EtalonUpdateResponse,
    uid: number,
) {
    const options = input.optionsByUnit?.[String(uid)]
    const stop = (options?.cfgDs?.blockDecision ?? options?.picture?.blockDecision) === 'IDCANCEL'
    return preview.preliminary.every((stage) => {
        if (stage.stage === 'Route') return true
        const [member] = stage.memberReports
        if (member.cancelled !== stop) return false
        if (!member.cancelled) return true
        if (member.matchedBlocks !== 0) return false
        if (stage.stage === 'Picture') return !stage.memberReports[0].changedBounds
        const [configuration] = stage.memberReports
        return (
            !configuration.changedDs &&
            !configuration.nestedFourSetClonedBlocks.length &&
            (Boolean(input.mask & 4) || (!configuration.changedCfg && !configuration.changedMeta))
        )
    })
}
