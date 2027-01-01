import {
    type loadAggregateScheme,
    type SchemeAnnotation,
    type SchemeKind,
} from '@/entities/aggregate'
import {fulcrumVibrationRows} from '@/entities/diagnosis'
import {
    schemeAreaRect,
    type DiagnosisSchemeMarker,
} from '@/entities/diagnosis/utils/diagnosis-scheme'

import type {Diagnosis} from '../model/diagnosis'

type Scheme = Awaited<ReturnType<typeof loadAggregateScheme>>
type Size = {width: number; height: number}
type Element = Scheme['elements'][number]
type Note = {
    heading: string
    rows: string[]
    showArrow: boolean
    line: {x1: number; y1: number; x2: number; y2: number}
}
export type SchemeArea = {
    kind: Element['kind'] | 'text' | 'note'
    id: string
    label: string
    number?: number
    note?: Note
    style: {
        left: string | number
        top: string | number
        width: string | number
        height: string | number
        fontSize?: number
        color?: string
    }
}

/** Описание значка читается вместе с областью детали. Сам значок не перехватывает мышь. */
export function markerDescription(marker: DiagnosisSchemeMarker) {
    const {name, probabilityLevel, strengthLevel} = marker.defect
    const strength = strengthLevel === 1 ? 'слабая' : strengthLevel === 2 ? 'средняя' : 'сильная'
    return `${name}, вероятность ${probabilityLevel === 2 ? 'средняя' : 'высокая'}, сила ${strength}`
}

function noteArea(
    point: Scheme['fulcrums'][number],
    kind: SchemeKind,
    size: Size,
    surface: Size,
    vibrations: Diagnosis['vibrations'],
): SchemeArea | undefined {
    const rect = schemeAreaRect(point[kind], size)
    if (!rect || !surface.width || !surface.height) return
    const rows = fulcrumVibrationRows(vibrations, point.number, point.note?.vertical)
    const heading =
        point.note?.description ||
        (point.note?.bearing ? `${point.number} ${point.note.bearing}` : String(point.number))
    const longestLine = Math.max(heading.length, ...rows.map((row) => row.length))
    const width = Math.max(46, Math.ceil(longestLine * 8.5) + 8)
    const height = Math.ceil((rows.length + 1) * 17.5) + 4
    const offset = point.note?.[kind]
    const left = Math.max(
        0,
        Math.min(
            surface.width - width,
            ((rect.left + rect.width) * surface.width) / 100 +
                4 +
                ((offset?.dx ?? 0) * surface.width) / size.width,
        ),
    )
    const top = Math.max(
        0,
        Math.min(
            surface.height - height,
            (rect.top * surface.height) / 100 -
                2 +
                ((offset?.dy ?? 0) * surface.height) / size.height,
        ),
    )
    const x1 = ((rect.left + rect.width / 2) * surface.width) / 100
    const y1 = ((rect.top + rect.height / 2) * surface.height) / 100
    return {
        kind: 'note',
        id: point.id,
        label: `Выноска опоры ${point.number}`,
        number: point.number,
        style: {left, top, width, height},
        note: {
            heading,
            rows,
            showArrow: offset?.showArrow !== false,
            line: {
                x1,
                y1,
                x2: Math.max(left, Math.min(left + width, x1)),
                y2: Math.max(top, Math.min(top + height, y1)),
            },
        },
    }
}

function orderedDetails(elements: Element[]) {
    const shafts = elements.filter((e) => e.kind === 'shaft')
    const wheels = elements.filter((e) => e.kind === 'supplement')
    return [
        ...elements.filter((e) => e.kind === 'fulcrum'),
        ...shafts.flatMap((s) => [s, ...wheels.filter((w) => w.shaftId === s.id)]),
        ...wheels.filter((w) => !shafts.some((s) => s.id === w.shaftId)),
        ...elements.filter((e) => e.kind === 'transmission'),
        ...elements.filter((e) => e.kind === 'block'),
    ]
}

/** Порядок попадания в Legacy — пометки блока, опоры, каждый вал со своими колёсами, передачи, сам блок. */
export function schemeAreas(
    scheme: Scheme,
    kind: SchemeKind,
    size: Size,
    surface: Size,
    vibrations?: Diagnosis['vibrations'],
) {
    const areas: SchemeArea[] = []
    const {elements, fulcrums, texts} = scheme
    const blocks = elements.filter((e) => e.kind === 'block').map((e) => e.id)
    // В DIEZre все прямоугольники уже заданы относительно общего изображения.
    // Старая разметка без ссылки на блок также доступна, без подстановки области блока.
    const group = (id?: string) => (id && blocks.includes(id) ? id : undefined)
    const unique = elements.filter(
        (e) => elements.filter((other) => other.id === e.id && other.kind === e.kind).length === 1,
    )
    for (const blockId of [undefined, ...new Set(blocks)]) {
        const members = unique.filter(
            (e) => group(e.kind === 'block' ? e.id : e.blockId) === blockId,
        )
        for (const text of texts) {
            if (!text.text || group(text.blockId) !== blockId) continue
            const rect = schemeAreaRect(text[kind], size)
            if (!rect) continue
            areas.push({
                kind: 'text',
                id: text.id,
                label: text.text,
                style: {
                    left: rect.left + '%',
                    top: rect.top + '%',
                    width: (rect.width * size.width) / 100,
                    height: (rect.height * size.height) / 100,
                    color: text.color,
                    fontSize: text.fontSize,
                },
            })
        }
        const ordered = orderedDetails(members)
        for (const e of ordered) {
            if (e.kind !== 'fulcrum') continue
            const point = fulcrums.find((f) => f.id === e.id)
            const note = point && noteArea(point, kind, size, surface, vibrations)
            if (note) areas.push(note)
        }
        for (const e of ordered) {
            const rect = schemeAreaRect(e[kind], size)
            if (!rect) continue
            const number =
                e.kind === 'fulcrum' ? fulcrums.find((f) => f.id === e.id)?.number : undefined
            areas.push({
                kind: e.kind,
                id: e.id,
                label: number ? `Опора ${number}` : e.label,
                number,
                style: {
                    left: rect.left + '%',
                    top: rect.top + '%',
                    width: rect.width + '%',
                    height: rect.height + '%',
                },
            })
        }
    }
    return areas
}

/** Отображает несохранённые линии опор на выбранном виде схемы. */
export function previewArrows(
    data: Scheme,
    kind: SchemeKind,
    changes: ReadonlyMap<string, Extract<SchemeAnnotation, {kind: 'note'}>>,
): Scheme {
    return {
        ...data,
        fulcrums: data.fulcrums.map((point) => {
            const arrow = changes.get(point.id)
            const {note} = point
            if (!arrow || !note) return point
            return {...point, note: {...note, [kind]: {...note[kind], showArrow: arrow.showArrow}}}
        }),
    }
}
