import {loadAggregateScheme, parseAggregateConfiguration} from '@/entities/aggregate'
import {getUnitRows} from '@/shared/api'

import {diagnosisRepository} from './api/diagnosis-repository'
import {diagnosisTargetsRepository} from './api/diagnosis-targets-repository'
import {diagnosisSchemeMarkers, markerStatus} from './utils/diagnosis-scheme'
import {isModernDiagnosis, resolveDiagnosisTargets} from './utils/diagnosis-targets'

/** Проверяет последний расчёт на схемах проверяемого агрегата без повторного диагностирования. */
export async function* checkDiagnosisPlacement(id: number, draft?: Record<string, unknown>) {
    const diagnosis = await diagnosisRepository.getLatest(id)
    if (!diagnosis) return
    let blocks = diagnosis.blocks
    const defects = blocks.flatMap((block) => block.defects)
    if (defects.some((d) => markerStatus(d).kind === 'unknown'))
        yield {
            code: 'DIAGNOSIS_MARKER_LEVELS',
            path: 'blocks',
            detail: 'В последнем диагнозе для части дефектов недостаточно данных для выбора значка.',
        }
    if (!defects.some((d) => markerStatus(d).kind === 'visible')) return
    const rows = draft ? [draft] : await getUnitRows(id)
    const {elements, images} = await loadAggregateScheme(id, rows)
    if (defects.some((d) => d.source)) {
        const [config, graph] = await Promise.all([
            isModernDiagnosis(blocks) ? undefined : diagnosisTargetsRepository.configuration(id),
            diagnosisTargetsRepository.graph(),
        ])
        blocks = resolveDiagnosisTargets(
            blocks,
            config,
            graph,
            parseAggregateConfiguration(rows, id),
        )
    }
    if (!images.functional && !images.cinematic) {
        const result = diagnosisSchemeMarkers(elements, blocks, 'functional', {width: 0, height: 0})
        if (result.missingTargets || result.unmapped.length)
            yield {
                code: 'DIAGNOSIS_MARKER_POSITION',
                path: 'blocks',
                detail: 'Для части дефектов последнего диагноза не удалось определить опору или деталь агрегата.',
            }
        return
    }
    for (const kind of ['functional', 'cinematic'] as const) {
        if (!images[kind]) continue
        let size = {width: 100, height: 100}
        if (elements.some((element) => element[kind]?.unit === 'px')) {
            const image = new Image()
            image.src = images[kind]
            try {
                await image.decode()
            } catch {
                const scheme = kind === 'functional' ? 'функциональную' : 'кинематическую'
                yield {
                    code: 'DIAGNOSIS_MARKER_UNCHECKED',
                    path: kind,
                    detail: 'Не удалось прочитать ' + scheme + ' схему для проверки значков.',
                }
                continue
            }
            size = {width: image.naturalWidth, height: image.naturalHeight}
        }
        const result = diagnosisSchemeMarkers(elements, blocks, kind, size)
        if (result.missingTargets || result.unmapped.length || result.unplaced.length) {
            const scheme = kind === 'functional' ? 'функциональной' : 'кинематической'
            yield {
                code: 'DIAGNOSIS_MARKER_POSITION',
                path: kind,
                detail: `Не удалось определить положение части значков последнего диагноза на ${scheme} схеме. Проверьте привязку дефектов к деталям и координаты областей.`,
            }
        }
    }
}
