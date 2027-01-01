import {useCallback, useLayoutEffect} from 'react'
import {useLocation, useNavigate, useSearchParams} from 'react-router'

import {useSessionStore} from '@/entities/session'
import {
    readCatalogPreference,
    writeCatalogPreference,
    type CatalogNode,
    type CatalogsTab,
} from '@/features/catalog-tree'
import {isCatalogTab} from '@/shared/config/routes'

const repairWorkSelectors = new Map<string, (code: string) => void>()
const repairWorkCompletions = new Map<string, {locationKey: string; code: string}>()

export function useCatalogsPage() {
    const [params, setParams] = useSearchParams()
    const {key: locationKey, hash, state} = useLocation()
    const navigate = useNavigate()
    const userId = useSessionStore((state) => state.user?.id)
    const tabParam = params.get('tab')
    const tab: CatalogsTab = isCatalogTab(tabParam) ? tabParam : 'bearings'
    const scope = `diez.catalogs.${userId ?? 'anonymous'}`
    const preferenceKey = `${scope}.${tab}.node`
    const repairWorkPreferenceKey = `${scope}.repair-works.node`
    const node = params.get('node')
    const selectedId = node ?? readCatalogPreference(preferenceKey)
    const hasExplicitSelection =
        Boolean(node) &&
        state?.restoringWorkspace !== true &&
        state?.restoringCatalogSelection !== true

    const rememberResolvedSelection = useCallback(() => {
        if (node) writeCatalogPreference(preferenceKey, node)
    }, [node, preferenceKey])

    function setTab(next: CatalogsTab) {
        if (next !== 'repair-works') repairWorkSelectors.delete(repairWorkPreferenceKey)
        const nextParams = new URLSearchParams(params)
        nextParams.set('tab', next)
        const saved = readCatalogPreference(`${scope}.${next}.node`)
        if (saved) nextParams.set('node', saved)
        else nextParams.delete('node')
        setParams(nextParams, {state: saved ? {restoringCatalogSelection: true} : null})
    }

    const setSelectedId = useCallback(
        (id: string | null, replace = false) => {
            writeCatalogPreference(preferenceKey, id)
            const nextParams = new URLSearchParams(params)
            if (id) nextParams.set('node', id)
            else nextParams.delete('node')
            setParams(nextParams, {replace})
        },
        [params, preferenceKey, setParams],
    )

    async function selectBearingAnalog(id: string, sourceModelId?: string) {
        if (!node && sourceModelId) {
            // Записываем исходную модель до того, как выбор аналога обновит локальный профиль.
            const sourceParams = new URLSearchParams(params)
            sourceParams.set('node', sourceModelId)
            await navigate(
                {search: `?${sourceParams}`, hash},
                {replace: true, state: {...state, restoringCatalogSelection: true}},
            )
        }
        setSelectedId(id)
    }

    // Обработчик активной страницы доступен и запросам, начатым до её открытия.
    useLayoutEffect(() => {
        if (tab !== 'repair-works') return
        repairWorkSelectors.set(repairWorkPreferenceKey, setSelectedId)
        const completion = repairWorkCompletions.get(repairWorkPreferenceKey)
        if (completion) {
            repairWorkCompletions.delete(repairWorkPreferenceKey)
            // Возврат через «Назад» открывает адрес, с которого запустили сохранение.
            if (completion.locationKey === locationKey) setSelectedId(completion.code, true)
        }
        return () => {
            if (repairWorkSelectors.get(repairWorkPreferenceKey) === setSelectedId)
                repairWorkSelectors.delete(repairWorkPreferenceKey)
        }
    }, [locationKey, repairWorkPreferenceKey, setSelectedId, tab])

    function selectCreatedRepairWork(code: string) {
        const select = repairWorkSelectors.get(repairWorkPreferenceKey)
        if (select) {
            select(code)
        } else {
            repairWorkCompletions.set(repairWorkPreferenceKey, {locationKey, code})
            writeCatalogPreference(repairWorkPreferenceKey, code)
        }
    }

    return {
        tab,
        setTab,
        selectedId,
        hasExplicitSelection,
        filterStorageKey: tab === 'repair-works' ? undefined : `${scope}.${tab}`,
        setSelectedId,
        selectBearingAnalog,
        selectCreatedRepairWork,
        rememberResolvedSelection,
        setSelected: (node: CatalogNode | null) => setSelectedId(node?.id ?? null),
    }
}
