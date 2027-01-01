import {useId} from 'react'
import {useForm} from 'react-hook-form'

import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input'
import {SelectField} from '@/shared/ui/select-field'

import type {FalconCollectModel} from '../hooks/useFalconCollect'

export function FalconConnection({collect}: {collect: FalconCollectModel}) {
    const {connection, target, busy, discover, select} = collect
    const hubId = useId()
    const pathId = useId()
    const {register, handleSubmit} = useForm({
        defaultValues: {hubUid: connection.requestedHubUid ?? ''},
    })
    const paths = connection.discovery?.candidatePaths
    const discoveryFailed = connection.failed === 'discovery'
    return (
        <div className="space-y-2 text-sm">
            <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={handleSubmit(({hubUid}) => discover(hubUid))}
            >
                {(discoveryFailed || connection.requestedHubUid !== undefined) && (
                    <label className="grid gap-1" htmlFor={hubId}>
                        Идентификатор Hub
                        <Input id={hubId} {...register('hubUid')} disabled={busy} />
                    </label>
                )}
                <Button size="sm" variant="outline" type="submit" disabled={busy}>
                    Проверить подключение
                </Button>
            </form>
            {paths && paths.length > 1 && (
                <label className="grid gap-2" htmlFor={pathId}>
                    Каталог Falcon
                    <SelectField
                        id={pathId}
                        aria-label="Каталог Falcon"
                        value={target?.collectPath ?? ''}
                        onValueChange={select}
                        disabled={busy}
                        options={[
                            {value: '', label: 'Выберите каталог'},
                            ...paths.map((path) => ({value: path, label: path})),
                        ]}
                    />
                </label>
            )}
            {target && !collect.routes.isError && (
                <output className="block wrap-break-word">
                    Каталог Falcon доступен. {paths?.length === 1 ? target.collectPath : ''}
                </output>
            )}
        </div>
    )
}
