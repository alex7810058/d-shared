import type {Diagnosis, DiagnosisDefect} from '../model/diagnosis'

type Position = {rect: {x: number; y: number; width: number; height: number}; unit: '%' | 'px'}
export type DiagnosisSchemeElement = {
    id: string
    kind: NonNullable<DiagnosisDefect['schemeTarget']>['kind'] | 'block'
    label: string
    functional: Position | null
    cinematic: Position | null
}
export type DiagnosisSchemeMarker = {
    key: string
    left: number
    top: number
    label: string
    defect: DiagnosisDefect
}

/** Переводит границы из координат исходной картинки в доли отображаемой схемы. */
export function schemeAreaRect(position: Position | null, size: {width: number; height: number}) {
    if (!position || !size.width || !size.height) return null
    const {rect, unit} = position
    const w = unit === '%' ? 100 : size.width
    const h = unit === '%' ? 100 : size.height
    if (
        ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) ||
        rect.x < 0 ||
        rect.y < 0 ||
        rect.width <= 0 ||
        rect.height <= 0 ||
        rect.x + rect.width > w ||
        rect.y + rect.height > h
    )
        return null
    return {
        left: (rect.x * 100) / w,
        top: (rect.y * 100) / h,
        width: (rect.width * 100) / w,
        height: (rect.height * 100) / h,
    }
}

export function markerStatus(defect: DiagnosisDefect) {
    const {probabilityLevel, strengthLevel} = defect
    if (probabilityLevel == null || strengthLevel == null) return {kind: 'unknown'} as const
    if (probabilityLevel < 2 || strengthLevel < 1) return {kind: 'hidden'} as const
    return {kind: 'visible', p: probabilityLevel, s: strengthLevel} as const
}

/** Выбирает состояние в порядке Legacy, используя только подтверждённую цель и область. */
export function diagnosisSchemeMarkers(
    elements: DiagnosisSchemeElement[],
    blocks: Diagnosis['blocks'],
    kind: 'functional' | 'cinematic',
    size: {width: number; height: number},
) {
    const selected = new Map<string, DiagnosisSchemeMarker>()
    const unmapped = new Set<string>(),
        unplaced = new Set<string>()
    let missingTargets = 0,
        missingLevels = 0
    for (const [blockIndex, block] of blocks.entries()) {
        for (const defect of block.defects) {
            const target = defect.schemeTarget
            const status = markerStatus(defect)
            if (status.kind === 'unknown') {
                missingLevels++
                continue
            }
            if (status.kind === 'hidden') continue
            const {p, s} = status
            if (!target) {
                missingTargets++
                continue
            }
            const matches = elements.filter((e) => e.kind === target.kind && e.id === target.id)
            if (matches.length !== 1) {
                unmapped.add(defect.name)
                continue
            }
            const element = matches[0]!
            const position = element[kind]
            if (!position || position.rect.width <= 0 || position.rect.height <= 0) {
                unplaced.add(element.label)
                continue
            }
            if (!size.width || !size.height) continue
            const area = schemeAreaRect(position, size)
            if (!area) {
                unplaced.add(element.label)
                continue
            }
            const key = `${blockIndex}:${Object.values(area).join(':')}`
            const saved = selected.get(key)?.defect
            if (!saved || saved.probabilityLevel! < p || saved.strengthLevel! < s) {
                selected.set(key, {
                    key,
                    left: area.left + area.width / 2,
                    top: area.top + area.height / 2,
                    label: element.label,
                    defect,
                })
            }
        }
    }
    return {
        markers: [...selected.values()],
        unmapped: [...unmapped],
        unplaced: [...unplaced],
        missingTargets,
        missingLevels,
    }
}
