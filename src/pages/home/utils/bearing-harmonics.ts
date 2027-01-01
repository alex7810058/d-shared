import {bearingFulcrumId} from '@/entities/aggregate'
import {isBearingCoefficientFirm, readBearingNumber} from '@/features/bearing-editor'

import type {BearingHarmonicsConfiguration} from '../api/bearing-harmonics-repository'

export type BearingHarmonicKind = 'outer' | 'inner' | 'rollers' | 'separator' | 'journal' | 'thrust'
export type BearingHarmonic = {bearingId: string; kind: BearingHarmonicKind; frequencyHz: number}

function rollingCoefficients(
    bearing: Record<string, unknown>,
    path: string,
): Array<[BearingHarmonicKind, number | undefined]> {
    const inner = readBearingNumber(bearing.d_in_mm)
    const outer = readBearingNumber(bearing.d_out_mm)
    const roller = readBearingNumber(bearing.d_roller_mm)
    const angle = readBearingNumber(bearing.contact_angle_deg)
    const [firm, ...subpath] = path.split(/[\\/]/)
    if (subpath.length && isBearingCoefficientFirm(firm)) {
        return [
            ['outer', outer],
            ['inner', inner],
            ['rollers', roller],
            ['separator', angle],
        ]
    }
    if (inner === undefined || outer === undefined || roller === undefined || angle === undefined)
        return []
    const count = readBearingNumber(bearing.rollers_cnt)
    const orbit = (inner + outer) / 2
    const ratio = roller / orbit
    if (orbit <= 0 || ratio <= 0 || ratio > 1) return []
    const temp = ratio * Math.cos((angle * Math.PI) / 180)
    const halfCount = count !== undefined && count > 0 ? count / 2 : undefined
    return [
        ['outer', halfCount === undefined ? undefined : halfCount * (1 - temp)],
        ['inner', halfCount === undefined ? undefined : halfCount * (1 + temp)],
        ['rollers', (orbit * (1 - temp * temp)) / roller],
        ['separator', 0.5 * (1 - temp)],
    ]
}

/** Возвращает подшипники однозначно определённой текущей опоры. */
export function getSpectrumPointBearings(config: BearingHarmonicsConfiguration, pointNo: number) {
    const matches = config.fulcrums.filter((item) => item.number === pointNo)
    if (matches.length !== 1) return []
    return config.bearings.filter((bearing): bearing is Record<string, unknown> & {id: string} => {
        return (
            bearingFulcrumId(bearing) === matches[0]?.fulcrumId &&
            typeof bearing.id === 'string' &&
            bearing.id.trim().length > 0
        )
    })
}

/** Вычисляет основные частоты подшипников текущей опоры для сохранённой F₀. */
export function bearingHarmonics(
    config: BearingHarmonicsConfiguration,
    pointNo: number,
    f0: number,
): BearingHarmonic[] {
    if (!Number.isFinite(f0) || f0 <= 0) return []
    return getSpectrumPointBearings(config, pointNo).flatMap((bearing) => {
        let coefficients: Array<[BearingHarmonicKind, number | undefined]>
        if (bearing.kind === 'slide') {
            coefficients = [
                ['journal', readBearingNumber(bearing.journal_pad_cnt) ?? 0],
                ['thrust', readBearingNumber(bearing.thrust_pad_cnt) ?? 0],
            ]
        } else if (bearing.kind === 'rolling') {
            const {catalogItemId, ciid} = bearing
            if (typeof catalogItemId !== 'number' || (ciid != null && typeof ciid !== 'string'))
                return []
            const catalog = config.catalog.filter((item) => item.id === catalogItemId)
            const path = catalog[0]?.path
            if (catalog.length !== 1 || typeof path !== 'string') return []
            if (ciid && catalog[0]?.ciid !== ciid.trim()) return []
            coefficients = rollingCoefficients(bearing, path)
        } else return []
        return coefficients.flatMap(([kind, coefficient]) => {
            if (coefficient === undefined) return []
            const frequencyHz = coefficient * f0
            return Number.isFinite(frequencyHz) && frequencyHz >= 0.001
                ? [{bearingId: bearing.id, kind, frequencyHz}]
                : []
        })
    })
}
