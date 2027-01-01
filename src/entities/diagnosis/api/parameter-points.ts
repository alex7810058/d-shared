import type {Diagnosis, DiagnosisParameter} from '../model/diagnosis'

/** Уточняет адрес ДП без постоянного ID одновременно для схемы и всех использующих его правил. */
export function bindParameterPoints(
    diagnosis: Diagnosis,
    resolve: (point: number) => number | null,
): Diagnosis {
    function bind(parameter: DiagnosisParameter) {
        const {source, fulcrumNumber} = parameter
        if (source?.fulcrumId || !fulcrumNumber) return parameter
        const pointNo = resolve(fulcrumNumber)
        if (pointNo === fulcrumNumber) return parameter
        // Без подтверждённого владельца оставляем результат в дефекте, но не даём
        // привязать его к чужой опоре по прежнему номеру или изменить её настройку.
        if (pointNo === null) return {...parameter, source: undefined, fulcrumNumber: null}
        const name = parameter.name.replace(
            / (\d+)( - \d+)?$/,
            (suffix, point: string, count?: string) =>
                Number(point) === fulcrumNumber ? ' ' + pointNo + (count ?? '') : suffix,
        )
        return source
            ? {...parameter, name, source: {...source, pointNo}}
            : {...parameter, name, fulcrumNumber: pointNo}
    }
    if (!diagnosis.parameters?.length && !diagnosis.blocks.length) return diagnosis
    return {
        ...diagnosis,
        parameters: diagnosis.parameters?.map(bind),
        blocks: diagnosis.blocks.map((block) => ({
            ...block,
            defects: block.defects.map((defect) => ({
                ...defect,
                parameters: defect.parameters.map(bind),
            })),
        })),
    }
}
