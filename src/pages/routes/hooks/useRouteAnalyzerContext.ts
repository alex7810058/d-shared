import {useState} from 'react'

import {useActiveAnalyzer} from '@/features/active-analyzer'

import type {MeasureRoute} from '../model/types'
import {routeEditorDeviceState} from '../utils/route-legacy-actions'
import {fingerprint} from '../utils/utils'
import type {RoutesPageModel} from './useRoutes'

/** Поддерживает контекст выбранного анализатора и область ручного редактора. */
export function useRouteAnalyzerContext(route: MeasureRoute, page: RoutesPageModel) {
    const [analyzer] = useActiveAnalyzer()
    const [manualSession, setManualSession] = useState({id: page.sessionId, revision: 0})
    if (manualSession.id !== page.sessionId)
        setManualSession({id: page.sessionId, revision: manualSession.revision + 1})
    const manualScopeKey = fingerprint({
        analyzerId: analyzer?.id,
        analyzerType: analyzer?.family ?? analyzer?.deviceType ?? analyzer?.model,
        typeCode: analyzer?.deviceTypeCode,
        unavailable: page.unavailable,
    })
    const selectedAnalyzer = analyzer?.family ?? analyzer?.deviceType ?? analyzer?.model
    const analyzerType = (selectedAnalyzer ?? '').toUpperCase().replace(/[\s_\-/]/g, '')
    const deviceState = routeEditorDeviceState(route, selectedAnalyzer)
    return {analyzer, manualSession, manualScopeKey, analyzerType, deviceState}
}
