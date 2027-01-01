import {Button} from '@/shared/ui/button'
import {DataState} from '@/shared/ui/data-state'

import type {DataImportPageModel} from '../hooks/useDataImport'

export function Std3300ConnectionState({
    connection,
}: {
    connection: DataImportPageModel['std3300Connection']
}) {
    if (!connection?.message) return null
    if (connection.checking) return <DataState tone="loading" title={connection.message} />

    return (
        <DataState
            title={connection.message}
            action={
                <Button variant="outline" size="sm" onClick={connection.retry}>
                    Повторить проверку подключения
                </Button>
            }
        />
    )
}
