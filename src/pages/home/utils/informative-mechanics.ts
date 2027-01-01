import type {BearingHarmonicsConfiguration} from '../api/bearing-harmonics-repository'

type Row = Record<string, unknown>
type Configuration = Pick<BearingHarmonicsConfiguration, 'fulcrums' | 'topology'>
type Item = {id: string; label: string; frequencyHz?: number}

function id(value: unknown): string {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
        const object = value as Row
        return id(object.value ?? object.id)
    }
    return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

// Редактор обновляет свои поля, а старые аналоги API могут остаться в той же строке.
function configuredField(row: Row, modern: string, editor: string) {
    return Object.hasOwn(row, editor) ? row[editor] : row[modern]
}

function link(row: Row, modern: string, editor: string): string {
    return id(configuredField(row, modern, editor))
}

function number(value: unknown): number | undefined {
    if (typeof value !== 'number' && typeof value !== 'string') return undefined
    if (typeof value === 'string' && !value.trim()) return undefined
    const result = Number(typeof value === 'string' ? value.replace(',', '.') : value)
    return Number.isFinite(result) && result > 0 ? result : undefined
}

function gearTeeth(row: Row, side: 'master' | 'slave') {
    const teeth = number(
        side === 'master'
            ? configuredField(row, 'numMaster', 'drivingElement')
            : configuredField(row, 'numSlave', 'drivenElement'),
    )
    return Number.isSafeInteger(teeth) ? teeth : undefined
}

/** Возвращает тип передачи из актуальных полей редактора или API. */
export function getTransmissionKind(row: Row): string {
    return id(configuredField(row, 'kind', 'type'))
}

/** Возвращает число зубьев либо диаметр шкива выбранной стороны. */
export function getTransmissionSideValue(row: Row, side: 'master' | 'slave') {
    const kind = getTransmissionKind(row)
    if (kind === 'gear') return gearTeeth(row, side)
    if (kind === 'sleeve') {
        const teeth = number(configuredField(row, 'numTeeth', 'drivingElement'))
        return Number.isSafeInteger(teeth) ? teeth : undefined
    }
    if (kind === 'belt') {
        const diameter = number(
            side === 'master'
                ? configuredField(row, 'diamMaster', 'drivingElement')
                : configuredField(row, 'diamSlave', 'drivenElement'),
        )
        return Number.isSafeInteger(diameter) ? diameter : undefined
    }
}

function ratio(row: Row): number | undefined {
    if (getTransmissionKind(row) === 'sleeve') return 1
    const meta = row._dies_cpp_copy_cfg_r15d2
    const metadata =
        meta && typeof meta === 'object' && !Array.isArray(meta) ? (meta as Row) : undefined
    const values =
        metadata?.version === 1 &&
        metadata.provenance === 'explicit-operator-cpp-value' &&
        metadata.values &&
        typeof metadata.values === 'object' &&
        !Array.isArray(metadata.values)
            ? (metadata.values as Row)
            : undefined
    const mode = id(row.ratioSource ?? values?.m_ratioSource)
    const editor = id(row.transmissionRatio)
    const resolved =
        mode === 'Ratio' || mode === '1'
            ? 'direct'
            : mode === 'MasterSlave' || mode === '0'
              ? 'by_teeth'
              : ''
    const selectedMode = Object.hasOwn(row, 'transmissionRatio') ? editor : resolved
    if (selectedMode === 'direct')
        return number(
            Object.hasOwn(row, 'ratio') ? row.ratio : (row.ratioValue ?? values?.m_ratioValue),
        )
    if (selectedMode !== 'by_teeth') return undefined
    const belt = getTransmissionKind(row) === 'belt'
    const master = belt
        ? number(configuredField(row, 'diamMaster', 'drivingElement'))
        : gearTeeth(row, 'master')
    const slave = belt
        ? number(configuredField(row, 'diamSlave', 'drivenElement'))
        : gearTeeth(row, 'slave')
    return master && slave ? master / slave : undefined
}

function unique(rows: Row[], key: string): Row | undefined {
    const found = rows.filter((row) => id(row.id) === key)
    return found.length === 1 ? found[0] : undefined
}

function multiply(frequency: number | undefined, factor: number | undefined): number | undefined {
    if (frequency === undefined || factor === undefined) return undefined
    const value = frequency * factor
    return Number.isFinite(value) && value > 0 ? value : undefined
}

/** Находит вал текущей опоры, его довески и передачи с подтверждёнными связями сторон. */
export function getSpectrumPointMechanics(config: Configuration, pointNo: number) {
    const topology = config.topology
    const [match, duplicate] = config.fulcrums.filter((item) => item.number === pointNo)
    if (!topology || !match || duplicate) return
    const {shafts, transmissions} = topology
    const fulcrum = unique(topology.fulcrums, match.fulcrumId)
    const shaftId = fulcrum && link(fulcrum, 'shaftId', 'shaft')
    const shaft = shaftId && unique(shafts, shaftId)
    if (!shaft || !shaftId) return

    function incoming(child: Row): {parent: Row; transmission: Row} | undefined {
        const childId = id(child.id)
        const parentId = link(child, 'masterShaftId', 'drivingShaft')
        const transmissionId = link(child, 'transmissionId', 'transmission')
        if (!childId || !parentId || !transmissionId || parentId === childId) return undefined
        const parent = unique(shafts, parentId)
        const transmission = unique(transmissions, transmissionId)
        if (
            !parent ||
            !transmission ||
            link(transmission, 'masterShaftId', 'master') !== parentId ||
            link(transmission, 'slaveShaftId', 'slave') !== childId
        )
            return undefined
        const consumers = shafts.filter(
            (s) => link(s, 'transmissionId', 'transmission') === transmissionId,
        )
        if (consumers.length !== 1) return undefined
        return {parent, transmission}
    }

    const outgoing = shafts.flatMap((child) => {
        const childId = id(child.id)
        if (!childId || !unique(shafts, childId)) return []
        const relation = incoming(child)
        return relation && id(relation.parent.id) === shaftId
            ? [{child, transmission: relation.transmission}]
            : []
    })
    const supplements = topology.supplements?.filter(
        (row) => link(row, 'shaftId', 'shaft') === shaftId,
    )
    return {incoming: incoming(shaft)?.transmission, outgoing, supplements}
}

/** Рассчитывает частоты валов и зубчатых передач, непосредственно связанных с валом опоры. */
export function getInformativeMechanics(
    config: Configuration,
    pointNo: number,
    f0: number | undefined,
): {
    drivingShaftHz?: number
    drivenShafts: Item[]
    drivingGears: Item[]
    drivenGearHz?: number
} {
    const empty = {drivenShafts: [], drivingGears: []}
    const mechanics = getSpectrumPointMechanics(config, pointNo)
    if (!mechanics) return empty
    const frequency = number(f0)
    const ownIncoming = mechanics.incoming
    const inputRatio = ownIncoming && ratio(ownIncoming)
    const drivingShaftHz = inputRatio ? multiply(frequency, 1 / inputRatio) : undefined
    const drivenGearHz =
        ownIncoming && getTransmissionKind(ownIncoming) === 'gear'
            ? multiply(frequency, gearTeeth(ownIncoming, 'slave'))
            : undefined
    const drivenShafts: Item[] = []
    const drivingGears: Item[] = []
    for (const {child, transmission} of mechanics.outgoing) {
        const childId = id(child.id)
        if (!['gear', 'belt'].includes(getTransmissionKind(transmission))) continue
        const name = id(child.name) || (id(child.number) ? `Вал ${id(child.number)}` : childId)
        drivenShafts.push({
            id: childId,
            label: name,
            frequencyHz: multiply(frequency, ratio(transmission)),
        })
        if (getTransmissionKind(transmission) !== 'gear') continue
        const teeth = gearTeeth(transmission, 'master')
        drivingGears.push({
            id: id(transmission.id),
            label: `${id(child.number) || name} - ${teeth ?? '—'}`,
            frequencyHz: multiply(frequency, teeth),
        })
    }
    return {drivingShaftHz, drivenShafts, drivingGears, drivenGearHz}
}
