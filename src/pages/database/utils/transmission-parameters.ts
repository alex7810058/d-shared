import {referenceValue, textValue, type DraftItem} from './utils'

/** Согласует изменённые параметры с полями диагностики, которые сервер уже вернул при чтении. */
export function syncTransmissionParameters(item: DraftItem, old: DraftItem | undefined) {
    const mode = referenceValue(item.transmissionRatio)
    if (mode !== 'direct' && mode !== 'by_teeth') return
    item.transmissionRatio = mode
    const typeChanged = old?.type !== item.type
    const modeChanged = referenceValue(old?.transmissionRatio) !== mode
    if (typeChanged && Object.hasOwn(item, 'kind')) item.kind = item.type
    if (modeChanged && Object.hasOwn(item, 'ratioSource'))
        item.ratioSource = mode === 'direct' ? 'Ratio' : 'MasterSlave'

    const sync = (field: string, value: unknown) => {
        if (!Object.hasOwn(item, field)) return
        const text = textValue(value).trim()
        if (text && Number.isFinite(Number(text))) item[field] = Number(text)
        else delete item[field]
    }
    if (mode === 'direct') {
        if (modeChanged || item.ratio !== old?.ratio) sync('ratioValue', item.ratio)
    } else if (modeChanged) delete item.ratioValue
    if (typeChanged) {
        if (item.type !== 'gear') {
            delete item.numMaster
            delete item.numSlave
        }
        if (item.type !== 'belt') {
            delete item.diamMaster
            delete item.diamSlave
        }
        if (item.type !== 'sleeve') delete item.numTeeth
    }
    if (mode !== 'by_teeth') return
    const driving =
        item.type === 'belt' ? 'diamMaster' : item.type === 'sleeve' ? 'numTeeth' : 'numMaster'
    if (typeChanged || modeChanged || item.drivingElement !== old?.drivingElement)
        sync(driving, item.drivingElement)
    if (
        item.type !== 'sleeve' &&
        (typeChanged || modeChanged || item.drivenElement !== old?.drivenElement)
    )
        sync(item.type === 'belt' ? 'diamSlave' : 'numSlave', item.drivenElement)
}
