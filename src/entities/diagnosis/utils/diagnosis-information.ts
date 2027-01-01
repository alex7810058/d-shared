import type {Reason} from '../api/diagnosis-reasons'
import type {Diagnosis} from '../model/diagnosis'

const directions = [
    ['axialSpectrum', 'осевого'],
    ['verticalSpectrum', 'вертикального'],
    ['horizontalSpectrum', 'горизонтального'],
] as const
const labels = {
    verticalOrHorizontalSpectrum:
        'не найден подходящий спектр в вертикальном или горизонтальном направлении',
    slidingBearing: 'не задан подшипник скольжения',
    rollingBearing: 'не задан подшипник качения',
    diagnosticParameter: 'не найден диагностический параметр',
    phaseSignal: 'не найден сигнал фазоотметчика',
    phaseOffset: 'не задано смещение от маркера фазоотметчика',
    calculationUndefined: 'не удалось вычислить значение параметра',
    excessUndefined: 'не удалось определить отношение значений параметров',
    unsupported: 'расчёт не поддерживается',
    unsupportedFormula: 'формула расчёта не поддерживается',
    manual: 'требуется ручной ввод',
    unresolved: 'источник данных не определён',
    rule: 'не задано правило диагностического состояния',
    wheel: 'не задано рабочее колесо',
    sleeve: 'не задана муфта',
    gear: 'не задано зубчатое зацепление',
    belt: 'не задана ременная передача',
}

const list = new Intl.ListFormat('ru-RU')

function describe(rows: Reason[]) {
    const codes = new Set<string>(rows.map((r) => r.code))
    const axes = directions.filter(([code]) => codes.has(code)).map(([, name]) => name)
    const spectra: string[] = []
    if (axes.length)
        spectra.push(`${list.format(axes)} ${axes.length > 1 ? 'спектров' : 'спектра'}`)
    if (codes.has('envelopeSpectrum')) spectra.push('спектра огибающей')
    const parts = spectra.length ? ['не хватает ' + list.format(spectra)] : []
    const required = new Set(rows.flatMap((r) => (r.requiredPointNo ? [r.requiredPointNo] : [])))
    for (const point of required) parts.push(`не найдена опора ${point}`)
    for (const [code, label] of Object.entries(labels)) {
        if (codes.has(code)) parts.push(label)
    }
    return parts.join(', ')
}

function informationRow(title: string, params: string[] = []) {
    return {title, params, comment: null}
}

/** Группирует причины по ID опоры и блока в порядке снимка, независимо от фильтра дефектов. */
export function diagnosisInformation(
    entries: Reason[],
    unknown: boolean,
    blocks: Diagnosis['blocks'],
) {
    type Group = {
        blockOrder: number
        pointOrder: number
        title: string
        rows: Reason[]
        disabled: string[]
    }
    const groups = new Map<string, Group>()
    const legacy: string[] = []
    for (const {id, order, name, defects} of blocks) {
        const disabled = defects.filter((d) => d.disabled).map((d) => d.name)
        if (!disabled.length) continue
        if (!id) {
            legacy.push(...disabled)
            continue
        }
        groups.set(JSON.stringify([id]), {
            blockOrder: order ?? Infinity,
            pointOrder: Infinity,
            title: `В блоке «${name}»`,
            rows: [],
            disabled,
        })
    }
    for (const row of entries) {
        const {pointId, block, pointNo} = row
        const key = JSON.stringify(pointNo ? [block?.id, pointId, pointNo] : [block?.id])
        const group = groups.get(key) ?? {
            blockOrder: block?.order ?? Infinity,
            pointOrder: row.pointOrder ?? pointNo ?? Infinity,
            title: pointNo
                ? `Для опоры ${pointNo}`
                : block
                  ? `В блоке «${block.name}»`
                  : 'По агрегату',
            rows: [],
            disabled: [],
        }
        if (row.code !== 'rule' || !group.disabled.length) group.rows.push(row)
        groups.set(key, group)
    }
    const result = []
    if (legacy.length)
        result.push(
            informationRow('Отключено из-за отсутствия правила ДС — ' + legacy.join(', '), legacy),
        )
    for (const group of [...groups.values()].sort(
        (a, b) => a.blockOrder - b.blockOrder || a.pointOrder - b.pointOrder,
    )) {
        if (group.disabled.length) {
            const action =
                group.disabled.length === 1 ? 'отключено состояние' : 'отключены состояния'
            result.push(
                informationRow(
                    `${group.title} из-за отсутствия правила ${action} ${list.format(group.disabled.map((name) => `«${name}»`))}`,
                    group.disabled,
                ),
            )
        }
        if (group.rows.length) result.push(informationRow(group.title + ' ' + describe(group.rows)))
    }
    if (unknown) result.push(informationRow('Для части параметров причина не сохранена'))
    return result
}
