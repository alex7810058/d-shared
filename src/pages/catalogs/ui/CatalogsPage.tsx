import {CatalogsTabs} from '@/features/catalog-tree'
import {DefectCatalog} from '@/features/defect-catalog'

import {useCatalogsPage} from '../hooks/useCatalogsPage'
import {CatalogContent} from './CatalogContent'

export function CatalogsPage() {
    const {
        tab,
        setTab,
        selectedId,
        hasExplicitSelection,
        setSelected,
        setSelectedId,
        selectBearingAnalog,
        selectCreatedRepairWork,
        rememberResolvedSelection,
        filterStorageKey,
    } = useCatalogsPage()
    return (
        <CatalogsTabs value={tab} onChange={setTab}>
            {tab === 'defects' ? (
                <DefectCatalog
                    key={filterStorageKey}
                    filterStorageKey={filterStorageKey}
                    selectedId={selectedId ? Number(selectedId) : undefined}
                    hasExplicitSelection={hasExplicitSelection}
                    onSelect={(id) => setSelectedId(String(id))}
                    onDeleted={() => setSelectedId(null, true)}
                    onSelectionResolved={rememberResolvedSelection}
                    layout="catalogs"
                />
            ) : (
                <CatalogContent
                    key={filterStorageKey ?? tab}
                    tab={tab}
                    filterStorageKey={filterStorageKey}
                    selectedId={selectedId}
                    hasExplicitSelection={hasExplicitSelection}
                    onSelect={setSelected}
                    onSelectId={setSelectedId}
                    onSelectBearingAnalog={selectBearingAnalog}
                    onSelectionResolved={rememberResolvedSelection}
                    onRepairWorkCreated={selectCreatedRepairWork}
                />
            )}
        </CatalogsTabs>
    )
}
