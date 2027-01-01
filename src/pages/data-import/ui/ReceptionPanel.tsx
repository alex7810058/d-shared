import {FolderOpen} from 'lucide-react'
import {useId, type ChangeEventHandler, type MouseEventHandler, type ReactNode} from 'react'

import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {Input} from '@/shared/ui/input'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/shared/ui/select'

type Option = {
    checked: boolean
    update?: (checked: boolean) => void
}

export type ReceptionPanelProps = {
    device: 'СТД-500' | 'СТД-510' | 'СТД-3300' | 'Falcon'
    busy: boolean
    connection?: ReactNode
    deviceDetails?: ReactNode
    loadParameters?: Option
    includeSignal?: Option
    receiveWithRoute?: Option
    autoUnpack?: Option
    saveFile?: Option
    interactive?: Option
    stepByStep?: Option
    fileSource?: {
        selected: boolean
        select: (selected: boolean) => void
        name?: string | null
        pick: () => void
        input?: {id: string; accept?: string; onChange: ChangeEventHandler<HTMLInputElement>}
    }
    folder?: {name?: string | null; pick?: () => void; retry?: () => void}
    onReceive?: MouseEventHandler<HTMLButtonElement>
    onView?: MouseEventHandler<HTMLButtonElement>
    onUnpack?: MouseEventHandler<HTMLButtonElement>
    previewAction?: ReactNode
}

export function ReceptionPanel({
    device,
    busy,
    connection,
    deviceDetails,
    loadParameters,
    includeSignal,
    receiveWithRoute,
    autoUnpack,
    saveFile,
    interactive,
    stepByStep,
    fileSource,
    folder,
    onReceive,
    onView,
    onUnpack,
    previewAction,
}: ReceptionPanelProps) {
    const titleId = useId()
    const sourceId = useId()
    const folderAction = fileSource?.selected
        ? `Открыть файл ${device}`
        : `Выбрать папку для файла ${device}`
    const picker = fileSource?.selected ? fileSource : folder
    const options = [
        {label: 'Выгружать сигналы', option: fileSource?.selected ? undefined : includeSignal},
        {label: 'Приём с параметрами', option: fileSource?.selected ? undefined : loadParameters},
        {label: 'Приём с маршрутом', option: fileSource?.selected ? undefined : receiveWithRoute},
        {label: 'Автораспаковка', option: fileSource?.selected ? undefined : autoUnpack},
        {
            label: 'Сохранить в файле',
            option: fileSource?.selected ? undefined : (saveFile ?? {checked: false}),
            showFolder: !!folder,
        },
        {label: 'Интерактивность', option: interactive},
        {label: 'Пошаговая распаковка', option: stepByStep},
    ]
    const folderControl = (
        <>
            <Button
                type="button"
                variant="ghost"
                size="icon"
                data-folder-selected={!!picker?.name}
                className="data-[folder-selected=false]:text-ink-muted disabled:text-ink-muted"
                aria-label={folderAction}
                title={folderAction}
                disabled={busy || !picker?.pick}
                onClick={picker?.pick}
            >
                <FolderOpen className="size-5" aria-hidden="true" />
            </Button>
            <span
                className="text-ink-muted min-w-0 truncate text-sm empty:hidden"
                title={picker?.name ?? undefined}
                aria-live="polite"
            >
                {picker?.name}
            </span>
        </>
    )

    return (
        <section aria-labelledby={titleId} className="bg-surface min-w-0 space-y-3 rounded p-4">
            <h2 id={titleId} className="text-xl font-semibold">
                Приём с {device}
            </h2>
            {connection}
            <div className="flex flex-wrap items-center gap-3 text-sm">
                <label htmlFor={sourceId}>Данные</label>
                <Select
                    value={fileSource?.selected ? 'files' : 'device'}
                    disabled={busy}
                    onValueChange={(value) => fileSource?.select(value === 'files')}
                >
                    <SelectTrigger id={sourceId} size="sm" className="w-56 max-w-full">
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent position="popper">
                        <SelectItem value="device">Прибор</SelectItem>
                        <SelectItem
                            value="files"
                            disabled={!fileSource}
                            title={fileSource ? undefined : 'Импорт измерений из файла недоступен'}
                        >
                            Файл
                        </SelectItem>
                    </SelectContent>
                </Select>
                {fileSource?.selected && folderControl}
                {fileSource?.input && (
                    <Input
                        {...fileSource.input}
                        type="file"
                        accept={fileSource.input.accept ?? '.std'}
                        aria-label={
                            device === 'Falcon' ? 'Файл Falcon' : `Файл измерений ${device}`
                        }
                        hidden
                    />
                )}
            </div>
            {!fileSource?.selected && deviceDetails}
            <div className="grid gap-3">
                {options.map(({label, option, showFolder}) => {
                    if (!option) return null
                    const {checked, update} = option
                    return (
                        <div key={label} className="flex min-w-0 items-center gap-2">
                            <label className="has-disabled:text-ink-muted flex w-fit items-center gap-3 text-sm">
                                <Checkbox
                                    checked={checked}
                                    disabled={busy || !update}
                                    onCheckedChange={update && ((value) => update(value === true))}
                                />
                                {label}
                            </label>
                            {showFolder && (
                                <>
                                    {folderControl}
                                    {folder?.retry && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={busy}
                                            onClick={folder.retry}
                                        >
                                            Сохранить принятый файл
                                        </Button>
                                    )}
                                </>
                            )}
                        </div>
                    )
                })}
            </div>
            <div className="flex flex-wrap gap-2">
                <Button size="sm" disabled={busy || !onReceive} onClick={onReceive}>
                    Приём
                </Button>
                {previewAction ?? (
                    <Button size="sm" variant="outline" disabled={busy || !onView} onClick={onView}>
                        Просмотр
                    </Button>
                )}
                <Button size="sm" variant="outline" disabled={busy || !onUnpack} onClick={onUnpack}>
                    Распаковка
                </Button>
            </div>
        </section>
    )
}
