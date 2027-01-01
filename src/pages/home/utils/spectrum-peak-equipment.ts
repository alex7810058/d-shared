import {readBearingNumber} from '@/features/bearing-editor'
import type {SpectraEntry} from '@/features/measurement-selection'

import type {BearingHarmonicsConfiguration} from '../api/bearing-harmonics-repository'
import {
    type BearingHarmonicKind,
    bearingHarmonics,
    getSpectrumPointBearings,
} from './bearing-harmonics'
import {
    getSpectrumPointMechanics,
    getTransmissionKind,
    getTransmissionSideValue,
} from './informative-mechanics'
import type {SpectrumCharacteristicFrequency} from './spectrum-peak-analysis'

type Row = Record<string, unknown>
type Spectrum = Pick<SpectraEntry, 'pointNo' | 'direction' | 'acsMode' | 'acsType' | 'recordKind'>
type Frequency = SpectrumCharacteristicFrequency

export type SpectrumPeakMechanics = {
    bodyCounts: number[]
    transmissions: {kind: 'gear' | 'sleeve' | 'belt'; factor: number}[]
}

const radialDirections = 0x01 | 0x02
const rollingKinds = ['outer', 'rollers', 'inner', 'separator'] as const
const bearingLabels: Record<BearingHarmonicKind, string> = {
    outer: 'Fнаруж',
    rollers: 'Fт.к',
    inner: 'Fвнут',
    separator: 'Fсеп',
    journal: 'Fоп.ч.',
    thrust: 'Fуп.ч.',
}

function carrier(frequencyHz: number, description: string): Frequency {
    return {frequencyHz, description, window: 'proportional'}
}

function sideband(frequencyHz: number, description: string): Frequency {
    return {frequencyHz, description, window: 'sideband'}
}

function withAdjacentSidebands(frequency: number, label: string, f0: number) {
    return [
        carrier(frequency, label),
        sideband(frequency + f0, '(' + label + ' + Fo)'),
        sideband(frequency - f0, '(' + label + ' - Fo)'),
    ]
}

function bearingFrequencies(config: BearingHarmonicsConfiguration, point: number, f0: number) {
    const harmonics = bearingHarmonics(config, point, f0)
    const slides: Frequency[] = []
    const rollers: Frequency[] = []
    for (const bearing of getSpectrumPointBearings(config, point)) {
        const frequencies = new Map(
            harmonics
                .filter(({bearingId}) => bearingId === bearing.id)
                .map(({kind, frequencyHz}) => [kind, frequencyHz]),
        )
        if (bearing.kind === 'slide') {
            const journal = frequencies.get('journal')
            if (!journal) continue
            slides.push(...withAdjacentSidebands(journal, bearingLabels.journal, f0))
            const thrust = frequencies.get('thrust')
            if (thrust) slides.push(...withAdjacentSidebands(thrust, bearingLabels.thrust, f0))
            else if (readBearingNumber(bearing.thrust_pad_cnt) === 0)
                slides.push(sideband(f0, '(Fуп.ч. + Fo)'), sideband(-f0, '(Fуп.ч. - Fo)'))
        } else if (frequencies.has('inner')) {
            const ordered = rollingKinds.flatMap((kind) => {
                const frequency = frequencies.get(kind)
                return frequency === undefined
                    ? []
                    : [{kind, frequency, label: bearingLabels[kind]}]
            })
            rollers.push(
                ...ordered.map(({frequency, label}) => carrier(frequency, label)),
                ...ordered.map(({frequency, label}) =>
                    sideband(frequency + f0, '(' + label + ' + Fo)'),
                ),
                ...ordered.map(({kind, frequency, label}) =>
                    sideband(
                        frequency - f0,
                        '(' + (kind === 'rollers' ? 'Fт.к.' : label) + ' - Fo)',
                    ),
                ),
            )
        }
    }
    return [...slides, ...rollers]
}

function workingBodies(row: Row) {
    const fields = {
        anchor: ['npoles', 'numPoles'],
        hammers: ['count', 'numHammers'],
        wheel: ['nblades', 'numBlades'],
    } as const
    const kind = row.type ?? row.kind
    if (kind !== 'anchor' && kind !== 'hammers' && kind !== 'wheel') return undefined
    const [editor, api] = fields[kind]
    const count = readBearingNumber(Object.hasOwn(row, editor) ? row[editor] : row[api])
    return count !== undefined && Number.isSafeInteger(count) && count > 0 ? count : undefined
}

function transmissionFrequencies(frequency: number, f0: number) {
    return [
        carrier(frequency, 'Fзуб'),
        ...[-4, -3, -2, -1, 1, 2, 3, 4].map((multiple) =>
            sideband(
                frequency + multiple * f0,
                '(Fзуб ' + (multiple < 0 ? '-' : '+') + ' ' + Math.abs(multiple) + '*Fo)',
            ),
        ),
    ]
}

/** Формирует подписи по параметрам довесков и сторон передач активного вала. */
export function getSpectrumPeakMechanicalFrequencies(equipment: SpectrumPeakMechanics, f0: number) {
    const supplements = equipment.bodyCounts.flatMap((count) => [
        carrier(count * f0, 'Nл*Fo'),
        carrier((count * f0) / 3, '(Nл/3)*Fo'),
    ])
    const sleeves: Frequency[] = []
    const transmissions: Frequency[] = []
    for (const {kind, factor} of equipment.transmissions) {
        if (kind === 'sleeve') sleeves.push(...withAdjacentSidebands(factor * f0, 'Fмуф', f0))
        else transmissions.push(...transmissionFrequencies(factor * f0, f0))
    }
    return [...supplements, ...sleeves, ...transmissions].filter(({frequencyHz}) =>
        Number.isFinite(frequencyHz),
    )
}

/** Готовит подтверждённые частоты оборудования обычного спектра в порядке Legacy. */
export function getSpectrumPeakEquipment(
    config: BearingHarmonicsConfiguration,
    entry: Spectrum,
    f0: number | undefined,
): Frequency[] {
    if (
        entry.acsMode !== 1 ||
        entry.acsType !== 1 ||
        entry.recordKind !== 'vector' ||
        f0 === undefined ||
        !Number.isFinite(f0) ||
        f0 <= 0
    )
        return []

    // Legacy уточняет частоты подшипников по вертикальным и горизонтальным спектрам.
    const bearings =
        (entry.direction & radialDirections) === 0
            ? bearingFrequencies(config, entry.pointNo, f0)
            : []
    const mechanics = getSpectrumPointMechanics(config, entry.pointNo)
    if (!mechanics) return bearings
    const bodyCounts =
        mechanics.supplements?.map(workingBodies).filter((value) => value !== undefined) ?? []
    const adjacent = [
        ...(mechanics.incoming ? [{transmission: mechanics.incoming, side: 'slave' as const}] : []),
        ...mechanics.outgoing.map(({transmission}) => ({transmission, side: 'master' as const})),
    ]
    const transmissions: SpectrumPeakMechanics['transmissions'] = []
    for (const {transmission, side} of adjacent) {
        const kind = getTransmissionKind(transmission)
        const factor = getTransmissionSideValue(transmission, side)
        if (factor && (kind === 'gear' || kind === 'belt' || kind === 'sleeve'))
            transmissions.push({kind, factor})
    }
    return [...bearings, ...getSpectrumPeakMechanicalFrequencies({bodyCounts, transmissions}, f0)]
}
