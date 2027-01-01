import {useState} from 'react'

import type {EditorConfigFields} from '../../../model/editor-config'
import type {DeviceCalculationFamily} from '../model/calculation-standard-family'
import {
    changeDeviceCalculationMode,
    loadDeviceCalculationFields,
    deviceCalculationProfiles,
    type CalculationExactField,
    type DeviceCalculationFields,
} from '../model/device-calculation-fields'

/** Хранит выбор списков и скрытые поля во время правки одной функции DiesSP. */
export function useDeviceCalculationFields(
    body: EditorConfigFields,
    changeBody: (body: EditorConfigFields) => void,
    family: DeviceCalculationFamily | undefined,
) {
    const [edited, setEdited] = useState<DeviceCalculationFields | null>(null)
    // Изменение от родителя загружает функцию заново, в том числе после отмены и сохранения.
    const profile = family && deviceCalculationProfiles[family]
    const fields = profile
        ? edited?.body === body
            ? edited
            : loadDeviceCalculationFields(body, profile)
        : null

    function change(next: EditorConfigFields) {
        if (fields) setEdited({...fields, body: next})
        changeBody(next)
    }

    function choosePreset(key: CalculationExactField, value: number, next: EditorConfigFields) {
        if (fields) setEdited({...fields, body: next, presets: {...fields.presets, [key]: value}})
        changeBody(next)
    }

    function changeMode(kind: string, mode: string) {
        if (!fields || !profile) return
        const next = changeDeviceCalculationMode(fields, kind, mode, profile)
        setEdited(next)
        changeBody(next.body)
    }

    return fields ? {presets: fields.presets, change, changeMode, choosePreset} : null
}
