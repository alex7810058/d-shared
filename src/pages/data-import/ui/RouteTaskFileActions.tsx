import {FolderOpen, Save} from 'lucide-react'
import {useRef, useState} from 'react'

import {Button} from '@/shared/ui/button'
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/shared/ui/dialog'
import {Input} from '@/shared/ui/input'

import type {RouteTaskModel} from '../hooks/useRouteTask'
import {useRouteTaskFile} from '../hooks/useRouteTaskFile'

export function RouteTaskFileActions({
    task,
    exchangeBusy,
    analyzerName,
    targetDeviceTypeCode,
    allowLegacySettings = true,
}: {
    task: RouteTaskModel
    exchangeBusy: boolean
    analyzerName: string
    targetDeviceTypeCode?: number
    allowLegacySettings?: boolean
}) {
    const input = useRef<HTMLInputElement>(null)
    const loadButton = useRef<HTMLButtonElement>(null)
    const [confirming, setConfirming] = useState(false)
    const {busy, save, choose, load} = useRouteTaskFile(
        task,
        targetDeviceTypeCode,
        allowLegacySettings,
    )
    const blocked = busy || exchangeBusy
    const hasEntries = task.entries.length > 0
    const saveLabel = 'Сохранить .mrs'
    const openLabel = 'Загрузить .mrs'

    function pickFile() {
        if (!blocked) choose(() => input.current?.click())
    }

    return (
        <div className="flex flex-wrap gap-2" aria-label="Файл состава задания">
            <Input
                ref={input}
                hidden
                type="file"
                accept=".mrs"
                aria-label={`Выбрать файл состава ${analyzerName}`}
                onChange={(event) => {
                    const file = event.currentTarget.files?.[0]
                    event.currentTarget.value = ''
                    load(file)
                }}
            />
            <Button
                size="sm"
                variant="outline"
                aria-label={saveLabel}
                title="Сохранить состав задания"
                disabled={blocked || !hasEntries}
                onClick={save}
            >
                <Save aria-hidden="true" />
                {saveLabel}
            </Button>
            <Button
                size="sm"
                variant="outline"
                ref={loadButton}
                aria-label={openLabel}
                title="Загрузить состав задания"
                disabled={blocked}
                onClick={() => (hasEntries ? setConfirming(true) : pickFile())}
            >
                <FolderOpen aria-hidden="true" />
                {openLabel}
            </Button>
            <Dialog open={confirming} onOpenChange={setConfirming}>
                <DialogContent
                    onCloseAutoFocus={(event) => {
                        event.preventDefault()
                        loadButton.current?.focus()
                    }}
                >
                    <DialogHeader>
                        <DialogTitle>Заменить состав задания?</DialogTitle>
                        <DialogDescription>
                            Текущий состав заменится после успешной загрузки файла.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setConfirming(false)}>
                            Отмена
                        </Button>
                        <Button
                            disabled={blocked}
                            onClick={() => {
                                setConfirming(false)
                                pickFile()
                            }}
                        >
                            Выбрать файл
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}
