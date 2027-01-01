import type {Std3300DeviceReceptionReport} from '../api/std3300-device-reception'

/** Объединяет исходы выбранных заданий, сохраняя различие чтения и записи. */
export function getStd3300DeviceReceptionState(report: Std3300DeviceReceptionReport) {
    const results = report.results
    if (results.every(({state}) => state === 'error')) return 'error'
    if (results.some(({state}) => state === 'error' || state === 'partial')) return 'partial'
    if (results.some(({state}) => state === 'read')) {
        return report.persistRequested ? 'partial' : 'read'
    }
    if (results.some(({state}) => state === 'saved')) return 'saved'
    if (results.some(({state}) => state === 'existing')) return 'existing'
    return 'empty'
}
