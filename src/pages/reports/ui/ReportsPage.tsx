import {useRef, useState} from 'react'

import {ReportDocumentDialog} from '@/features/diagnosis-report'
import {useEquipmentSelection} from '@/features/equipment-tree'
import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'
import {PageHeader} from '@/shared/ui/page-header'

import type {ReportProfile} from '../api/report-catalog'
import {useReportCatalog} from '../hooks/useReportCatalog'
import {useReportSelection} from '../hooks/useReportSelection'
import {DeleteReportDialog} from './DeleteReportDialog'
import {ReportDetailsDialog} from './ReportDetailsDialog'
import {ReportEditor} from './ReportEditor'
import {ReportList} from './ReportList'
import {ReportProperties} from './ReportProperties'

export function ReportsPage() {
    const {selected, tab} = useEquipmentSelection()
    const value = tab === 'aggregates' && selected?.kind === 'unit' ? Number(selected.sourceId) : 0
    const uid = Number.isSafeInteger(value) && value > 0 ? value : 0
    return <ReportWorkspace key={uid} uid={uid} name={uid ? selected?.name : undefined} />
}

function ReportWorkspace({uid, name}: {uid: number; name?: string}) {
    const catalog = useReportCatalog()
    const {items, query, defaultReportId} = catalog
    const selection = useReportSelection(uid, items, defaultReportId)
    const [editor, setEditor] = useState<{source?: ReportProfile} | null>(null)
    const [deleting, setDeleting] = useState<ReportProfile | null>(null)
    const [settings, showSettings] = useState(false)
    const confirmButton = useRef<HTMLButtonElement>(null)

    return (
        <section className="font-ui bg-workspace-bg @container flex min-h-full min-w-0 flex-col">
            <PageHeader
                title="Отчёты"
                titleClassName={name ? 'sr-only' : 'type-heading'}
                subtitle={name && <h2 className="type-heading wrap-anywhere">{name}</h2>}
                className="border-gray-10 border-b bg-white px-[clamp(16px,3.34vw,64px)] pt-8 pb-2"
                rowClassName="items-center gap-3"
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        {selection.pending && (
                            <Button
                                size="sm"
                                variant="outline"
                                className="text-base"
                                onClick={selection.cancel}
                            >
                                Отмена
                            </Button>
                        )}
                        <Button
                            ref={confirmButton}
                            size="sm"
                            className="rounded-sm text-base font-normal"
                            disabled={!uid || !selection.selected || selection.pending}
                            title={uid ? 'Сформировать отчёт' : 'Выберите агрегат на «Главной»'}
                            onClick={() => void selection.open()}
                        >
                            Сформировать отчёт
                        </Button>
                    </div>
                }
            />
            <div className="m-4 grid min-w-0 grid-cols-[minmax(0,34rem)] items-start justify-start gap-4 @min-[760px]:grid-cols-[minmax(0,34rem)_minmax(0,24rem)]">
                <div className="min-w-0 rounded-xl bg-white p-2 sm:p-5">
                    {query.isPending ? (
                        <DataState title="Загрузка шаблонов" tone="loading" />
                    ) : query.isError && !query.data ? (
                        <DataState
                            title="Не удалось загрузить шаблоны отчётов"
                            tone="error"
                            action={
                                <Button variant="outline" onClick={() => void query.refetch()}>
                                    Повторить
                                </Button>
                            }
                        />
                    ) : (
                        <ReportList
                            items={items}
                            selection={selection}
                            defaultId={defaultReportId}
                            onCreate={(source) => setEditor({source})}
                            makeDefault={catalog.setDefault}
                            onDelete={setDeleting}
                            onSettings={() => showSettings(true)}
                        />
                    )}
                </div>
                {selection.selected && <ReportProperties profile={selection.selected} />}
            </div>
            {deleting && (
                <DeleteReportDialog
                    item={deleting}
                    defaultId={defaultReportId}
                    close={() => setDeleting(null)}
                    deleted={() => selection.select(undefined)}
                />
            )}
            {editor && (
                <ReportEditor
                    uid={uid}
                    source={editor.source}
                    supportsAppearance={query.data?.supportsAppearance === true}
                    items={items}
                    close={() => setEditor(null)}
                    saved={(id) => {
                        selection.select(id)
                        setEditor(null)
                    }}
                />
            )}
            {settings && catalog.details && (
                <ReportDetailsDialog
                    details={catalog.details}
                    save={catalog.saveDetails}
                    close={() => showSettings(false)}
                />
            )}
            <ReportDocumentDialog
                document={selection.document}
                close={selection.close}
                confirmButton={confirmButton}
            />
        </section>
    )
}
