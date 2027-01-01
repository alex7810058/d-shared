import {useRef, useState} from 'react'

import type {ManualRouteContextRequest, ManualTreeCommand} from './useManualRouteFunctionEditor'

/** Управляет запросами на действия в дереве ручного редактора. */
export function useManualTreeRequest(onFirstFunctionOpened?: () => void) {
    const [manualContextRequest, setManualContextRequest] = useState<ManualRouteContextRequest>()
    const manualContextVersion = useRef(0)
    function requestManualAction(request: ManualTreeCommand) {
        setManualContextRequest({...request, version: ++manualContextVersion.current})
    }
    const contextRequest: ManualRouteContextRequest | undefined = onFirstFunctionOpened
        ? {version: 0, target: {kind: 'route'}, action: 'add'}
        : manualContextRequest
    function onContextRequestConsumed(version: number) {
        if (version === 0) onFirstFunctionOpened?.()
        setManualContextRequest((current) => (current?.version === version ? undefined : current))
    }
    return {contextRequest, onContextRequestConsumed, requestManualAction}
}
