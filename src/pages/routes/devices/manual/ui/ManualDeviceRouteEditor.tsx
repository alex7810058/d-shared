import type {ComponentProps} from 'react'

import {manualRouteDevices, type ManualRouteFamily} from '../../../model/creation'
import {normalizeRouteFunctionDisplayName} from '../../../model/route-function-display-name'
import type {FalconFormFields} from '../../falcon/model/falcon-form'
import {falconStandardName} from '../../falcon/model/falcon-names'
import {FalconFunctionPanel} from '../../falcon/ui/FalconFunctionPanel'
import {newFalconItem, updateFalconItem} from '../../falcon/utils/falcon-function'
import {Std510FunctionPanel} from '../../std510/ui/Std510FunctionPanel'
import {newStd510Item, updateStd510Item} from '../../std510/utils/std510-function'
import type {ManualRouteFunctionProfile} from '../hooks/useManualRouteFunctionEditor'
import {ManualRouteEditor} from './ManualRouteEditor'

const falconProfile = {
    ...manualRouteDevices.FALCON,
    newItem: newFalconItem,
    updateItem: updateFalconItem,
    previewDraftName: (fields) =>
        normalizeRouteFunctionDisplayName(fields.customRouteName) ?? falconStandardName(fields),
} satisfies ManualRouteFunctionProfile<FalconFormFields>
const std510Profile = {
    ...manualRouteDevices.STD510,
    newItem: newStd510Item,
    updateItem: updateStd510Item,
}

/** Подключает к общему редактору форму и настройки выбранного семейства приборов. */
export function ManualDeviceRouteEditor({
    family,
    ...editorProps
}: Omit<ComponentProps<typeof ManualRouteEditor>, 'profile' | 'Panel'> & {
    family: ManualRouteFamily
}) {
    return family === 'FALCON' ? (
        <ManualRouteEditor {...editorProps} profile={falconProfile} Panel={FalconFunctionPanel} />
    ) : (
        <ManualRouteEditor {...editorProps} profile={std510Profile} Panel={Std510FunctionPanel} />
    )
}
