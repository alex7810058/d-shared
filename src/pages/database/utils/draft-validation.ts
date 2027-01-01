import {canonicalBlock, readBlock} from '@/entities/aggregate'

import type {AggregateDraft} from '../api/aggregate-draft-api'
import {sameConfiguration} from '../utils/configuration'
import {syncFulcrumSensitivity} from './fulcrum-sensitivity'
import {nestedItems} from './nested-elements'
import {syncTransmissionParameters} from './transmission-parameters'
import {
    textValue,
    referenceValue,
    shaftCalculationModes,
    transmissionRatio,
    type DraftItem,
} from './utils'

function drivingShaftId(shaft: DraftItem | undefined) {
    return referenceValue(shaft?.drivingShaft) || referenceValue(shaft?.masterShaftId)
}

/** Перечисляет сохранённые связи валов, для которых ещё не выбрана передача. */
export function missingTransmissionWarning(shafts: AggregateDraft['shafts']) {
    const numbers = new Map(shafts.map((shaft) => [shaft.id, textValue(shaft.number) || shaft.id]))
    const messages: string[] = []
    for (const shaft of shafts) {
        if (shaft.id === '__fp__') continue
        const driver = drivingShaftId(shaft)
        if (!driver || referenceValue(shaft.transmission) || referenceValue(shaft.transmissionId))
            continue
        const master = numbers.get(driver)
        if (master)
            messages.push(
                `Нет передачи с ведущего вала ${master} для вала ${numbers.get(shaft.id)}.`,
            )
    }
    if (messages.length) return `Конфигурация сохранена. ${messages.join(' ')}`
}

/** Сообщает о параметрах передачи, которые нужно исправить перед расчётом. */
export function transmissionParameterWarning(item: DraftItem): string | undefined {
    if (item.type === 'sleeve') return
    const mode = referenceValue(item.transmissionRatio)
    if (mode === 'by_teeth')
        return transmissionRatio(item)
            ? undefined
            : 'Проверьте параметры передачи. Значения ведущего и ведомого элементов должны быть числами и не могут равняться нулю.'
    const ratio = textValue(item.ratio)
    if (mode === 'direct' && Number(ratio) === 0) return 'Введите ненулевое передаточное отношение.'
    if (ratio.trim() && !Number.isFinite(Number(ratio)))
        return 'Передаточное отношение должно быть числом.'
}

function isExplicitZero(value: unknown) {
    const text = textValue(value).trim()
    return text !== '' && Number(text) === 0
}

/** Проверяет значения в выбранном блоке или во всей машине. Соседние блоки сохраняет для проверки связей. */
export function draftForCheck(draft: AggregateDraft, blockId?: string) {
    const blocks = draft.blocks.map((input) => {
        if (blockId !== undefined && input.id !== blockId) return readBlock(input)
        const block = canonicalBlock(input)
        if (isExplicitZero(block.maxSpeed)) block.maxSpeed = 0
        if (isExplicitZero(block.foMin) && isExplicitZero(block.foMax)) {
            delete block.foMin
            delete block.foMax
        }
        return block
    })
    const {diagnosticStatesForCheck, workingTargetsForCheck, ...unit} = draft
    const targets = new Map(nestedItems(workingTargetsForCheck).map((row) => [row.id, row]))
    if (!blockId && targets.size && Array.isArray(unit.possible_defects))
        unit.possible_defects = nestedItems(unit.possible_defects).map((card) => {
            const target = targets.get(card.id)
            return target && target.input === card.number ? {...card, number: target.number} : card
        })
    return {
        ...unit,
        blocks,
        ...(diagnosticStatesForCheck !== undefined && {
            dies_editable_diagnostic_states: diagnosticStatesForCheck,
        }),
    }
}

function prepareBlockParameters(input: DraftItem, original: DraftItem | undefined) {
    const block = canonicalBlock(input)
    const resetSpeed = isExplicitZero(block.maxSpeed)
    if (resetSpeed && input.maxSpeed !== original?.maxSpeed) delete block.maxSpeed
    const name = textValue(block.name) || 'Блок'
    if (block.btwRepair != null && block.btwRepair !== original?.btwRepair) {
        const hours = block.btwRepair
        if (
            typeof hours !== 'number' ||
            !Number.isInteger(hours) ||
            hours < -2147483648 ||
            hours > 2147483647
        )
            throw Error(
                `${name}. Межремонтный период должен быть целым числом часов от −2147483648 до 2147483647.`,
            )
    }
    const hasValue = (value: unknown) => value != null && value !== ''
    const normalize = (key: 'maxSpeed' | 'foMin' | 'foMax', label: string) => {
        const value = block[key]
        if (!hasValue(value)) {
            delete block[key]
            return undefined
        }
        const number = Number(textValue(value))
        if (!Number.isFinite(number) || number <= 0)
            throw Error(`${name}. ${label} должна быть положительным числом.`)
        block[key] = number
        return number
    }

    if (block.maxSpeed !== original?.maxSpeed && !resetSpeed) {
        if (
            normalize('maxSpeed', 'Максимальная виброскорость') === undefined &&
            hasValue(original?.maxSpeed)
        )
            throw Error(`${name}. Укажите максимальную виброскорость.`)
    }
    if (block.foMin === original?.foMin && block.foMax === original?.foMax) return block
    // Два нуля снимают диапазон. При правке соседнего поля исходные нули остаются.
    if (isExplicitZero(block.foMin)) delete block.foMin
    if (isExplicitZero(block.foMax)) delete block.foMax
    const resetBounds = isExplicitZero(input.foMin) && isExplicitZero(input.foMax)
    const min = normalize('foMin', 'Нижняя граница поиска оборотной частоты')
    const max = normalize('foMax', 'Верхняя граница поиска оборотной частоты')
    const hadBound = hasValue(original?.foMin) || hasValue(original?.foMax)
    if (min === undefined && max === undefined && (!hadBound || resetBounds)) return block
    if (min === undefined || max === undefined)
        throw Error(`${name}. Укажите обе границы поиска оборотной частоты.`)
    if (max < min)
        throw Error(`${name}. Верхняя граница поиска оборотной частоты должна быть не ниже нижней.`)
    return block
}

/** Проверяет черновик и синхронизирует обратные связи изменённых валов и передач. */
export function prepareDraft(original: AggregateDraft, values: AggregateDraft): AggregateDraft {
    const draft = structuredClone(values)
    const originalShafts = new Map(original.shafts.map((shaft) => [shaft.id, shaft]))
    const originalFulcrums = new Map(original.fulcrums.map((item) => [item.id, item]))
    for (const item of draft.fulcrums) syncFulcrumSensitivity(item, originalFulcrums.get(item.id))
    const originalBlocks = new Map(original.blocks.map((block) => [block.id, readBlock(block)]))
    draft.blocks = draft.blocks.map((block) =>
        prepareBlockParameters(block, originalBlocks.get(block.id)),
    )
    for (const shaft of draft.shafts) {
        if (shaft.id === '__fp__' || !Object.hasOwn(shaft, 'sfMode')) continue
        const old = originalShafts.get(shaft.id)
        if (shaft.calculationMode === old?.calculationMode) continue
        const code = shaftCalculationModes.findIndex((mode) => mode === shaft.calculationMode)
        if (code >= 0) shaft.sfMode = code
    }
    for (const transmission of draft.transmissions) {
        const old = original.transmissions.find((row) => row.id === transmission.id)
        const mode = referenceValue(transmission.transmissionRatio)
        if (transmission.type === 'sleeve') {
            transmission.ratio = '1'
            transmission.transmissionRatio = 'by_teeth'
        } else if (mode === 'by_teeth') {
            const ratio = transmissionRatio(transmission)
            if (ratio || !sameConfiguration(old, transmission)) transmission.ratio = ratio
        }
        syncTransmissionParameters(transmission, old)
    }
    const changed = draft.shafts.filter((shaft) => {
        const old = originalShafts.get(shaft.id)
        const transmission = referenceValue(shaft.transmission)
        return (
            referenceValue(old?.drivingShaft) !== referenceValue(shaft.drivingShaft) ||
            referenceValue(old?.transmission) !== transmission ||
            (!!transmission &&
                (old?.block !== shaft.block ||
                    original.transmissions.find((row) => row.id === transmission)?.block !==
                        draft.transmissions.find((row) => row.id === transmission)?.block))
        )
    })
    for (const shaft of changed) {
        const old = originalShafts.get(shaft.id)
        const oldDriver = drivingShaftId(old)
        const driver = drivingShaftId(shaft)
        if (driver !== oldDriver) {
            const before = draft.shafts.find((row) => row.id === oldDriver)
            const after = draft.shafts.find((row) => row.id === driver)
            if (before && Array.isArray(before.slaveShaftIds))
                before.slaveShaftIds = before.slaveShaftIds.filter((id) => id !== shaft.id)
            if (
                after &&
                Array.isArray(after.slaveShaftIds) &&
                !after.slaveShaftIds.includes(shaft.id)
            )
                after.slaveShaftIds.push(shaft.id)
        }
        const previous = draft.transmissions.find((t) => t.id === referenceValue(old?.transmission))
        if (previous && referenceValue(previous.slave) === shaft.id) {
            previous.master = ''
            previous.slave = ''
        }
    }
    for (const shaft of changed) {
        const driving = referenceValue(shaft.drivingShaft),
            transmissionId = referenceValue(shaft.transmission)
        if (!driving || !transmissionId) continue
        const transmission = draft.transmissions.find((t) => t.id === transmissionId)
        if (
            !transmission ||
            (referenceValue(transmission.slave) && referenceValue(transmission.slave) !== shaft.id)
        )
            continue
        transmission.master = driving
        transmission.slave = shaft.id
    }
    for (const item of draft.fulcrums) {
        if (
            sameConfiguration(
                original.fulcrums.find((row) => row.id === item.id),
                item,
            )
        )
            continue
        const number = textValue(item.number)
        if (/^[1-9]\d*$/.test(number) && Number.isSafeInteger(Number(number)))
            item.number = Number(number)
        else if (!number) delete item.number
    }
    return draft
}
