import {useRef, type RefObject} from 'react'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'

import type {OpenProtocol} from '../hooks/useReportDocument'
import {useReportExport} from '../hooks/useReportExport'

function OfficeDownloads({protocol}: {protocol: OpenProtocol}) {
    const {save, pending} = useReportExport(protocol)
    return (['docx', 'odt'] as const).map((format) => (
        <Button
            type="button"
            key={format}
            size="sm"
            variant="outline"
            disabled={!!pending}
            onClick={() => save(format)}
        >
            {pending === format ? 'Формирование' : 'Сохранить'} {format.toUpperCase()}
        </Button>
    ))
}

export function ReportDocumentDialog({
    document,
    close,
    confirmButton,
}: {
    document: OpenProtocol | null
    close: () => void
    confirmButton: RefObject<HTMLButtonElement | null>
}) {
    const saveButton = useRef<HTMLAnchorElement>(null)
    return (
        <Dialog
            open={Boolean(document)}
            onOpenChange={(open) => {
                if (!open) close()
            }}
        >
            {document && (
                <DialogContent
                    onOpenAutoFocus={(event) => {
                        event.preventDefault()
                        saveButton.current?.focus()
                    }}
                    onCloseAutoFocus={(event) => {
                        event.preventDefault()
                        confirmButton.current?.focus()
                    }}
                    className="grid h-[min(90dvh,980px)] grid-cols-1 grid-rows-[auto_minmax(0,1fr)_auto] gap-3 p-4 sm:max-w-[min(90vw,1120px)]"
                >
                    <DialogHeader>
                        <DialogTitle className="-mx-4 -mt-4 h-14 min-h-14 py-0">
                            Протокол
                        </DialogTitle>
                        <DialogDescription className="sr-only">
                            Предпросмотр протокола в формате PDF.
                        </DialogDescription>
                    </DialogHeader>
                    <iframe
                        title="Протокол, PDF"
                        src={document.url}
                        className="size-full min-w-0 rounded border"
                    />
                    <div className="flex flex-wrap justify-end gap-2">
                        <Button asChild size="sm" variant="outline">
                            <a ref={saveButton} href={document.url} download={document.name}>
                                Сохранить PDF
                            </a>
                        </Button>
                        <OfficeDownloads protocol={document} />
                    </div>
                </DialogContent>
            )}
        </Dialog>
    )
}
