import type {CatalogItem} from '@/entities/catalog'
import {RepairWorkForm, repairWorkName} from '@/features/repair-work-editor'
import {DescriptionList} from '@/shared/ui/description-list'
import {EditorHeader} from '@/shared/ui/editor-header'
import {ScrollPanel} from '@/shared/ui/scroll-area'

export function RepairWorkDetails({
    item,
    canEdit,
    onSaved,
}: {
    item: CatalogItem
    canEdit: boolean
    onSaved: (item: CatalogItem) => void
}) {
    return (
        <section aria-label="Свойства записи справочника" className="h-full min-h-0 p-4">
            {canEdit ? (
                <RepairWorkForm
                    key={item.id}
                    entry={{item}}
                    onSaved={(saved) => {
                        if (saved.ciid && saved.ciid !== item.ciid) onSaved(saved)
                    }}
                />
            ) : (
                <div className="flex h-full min-h-0 flex-col gap-4">
                    <EditorHeader title={item.name} />
                    <ScrollPanel>
                        <div className="catalog-fields">
                            <DescriptionList
                                variant="form"
                                fields={[
                                    ['Код работы', item.ciid ?? undefined],
                                    ['Название работы', repairWorkName(item)],
                                ]}
                            />
                        </div>
                    </ScrollPanel>
                </div>
            )}
        </section>
    )
}
