import {Button} from '@/shared/ui/button'
import {Checkbox} from '@/shared/ui/checkbox'
import {DataState} from '@/shared/ui/data-state'

import type {FalconCollectModel} from '../hooks/useFalconCollect'
import type {useFalconReception} from '../hooks/useFalconReception'
import {useReceptionFilePicker} from '../hooks/useReceptionFileSource'
import {FalconConnection} from './FalconConnection'
import {FalconReceptionDetails} from './FalconReceptionDetails'
import {ReceivedDataDialog} from './ReceivedDataDialog'
import {ReceptionPanel} from './ReceptionPanel'

type Reception = ReturnType<typeof useFalconReception>
type Props = {collect: FalconCollectModel; reception: Reception}

function FalconReceptionRoutes({collect, reception}: Props) {
    if (!collect.target || collect.routes.isError) return null
    const entries = collect.routes.data?.routes ?? []

    return (
        <>
            {collect.routes.isFetching ? (
                <DataState tone="loading" title="Чтение каталога Falcon…" />
            ) : !entries.length ? (
                <DataState title="В каталоге Falcon нет маршрутов" />
            ) : null}
            {!!entries.length && (
                <fieldset
                    className="space-y-2"
                    disabled={collect.busy || collect.routes.isFetching}
                >
                    <legend className="mb-2 text-sm">Маршруты на Falcon</legend>
                    {entries.map(({routeName, routeLocation}) => (
                        <label key={routeLocation} className="flex items-center gap-2 text-sm">
                            <Checkbox
                                checked={reception.routes.some(
                                    (route) => route.routeLocation === routeLocation,
                                )}
                                onCheckedChange={(checked) =>
                                    reception.toggleRoute(routeLocation, checked === true)
                                }
                            />
                            {routeName} · {routeLocation}
                        </label>
                    ))}
                </fieldset>
            )}
        </>
    )
}

export function FalconReceptionPanel({collect, reception}: Props) {
    const {report, source} = reception
    const {pick, input} = useReceptionFilePicker(reception.selectFile)
    const fileSelected = source === 'file'
    const openFile = fileSelected && reception.canOpenFile ? reception.openFile : undefined

    return (
        <>
            <ReceptionPanel
                device="Falcon"
                busy={collect.busy}
                deviceDetails={
                    <>
                        <FalconConnection collect={collect} />
                        <FalconReceptionRoutes collect={collect} reception={reception} />
                    </>
                }
                fileSource={{
                    selected: fileSelected,
                    select: (selected) => reception.changeSource(selected ? 'file' : 'device'),
                    name: reception.fileName,
                    pick,
                    input: fileSelected ? {...input, accept: '.opd,.zdl,.zld'} : undefined,
                }}
                receiveWithRoute={{checked: false}}
                saveFile={{checked: reception.saveFile, update: reception.setSaveFile}}
                autoUnpack={{checked: reception.autoUnpack, update: reception.setAutoUnpack}}
                interactive={{checked: reception.interactive, update: reception.setInteractive}}
                stepByStep={{checked: false}}
                onReceive={reception.canReceive ? reception.receive : undefined}
                onView={openFile}
                onUnpack={openFile}
            />
            <ReceivedDataDialog
                title="Полученные данные Falcon"
                contentClassName="sm:max-w-3xl"
                routeName={reception.label}
                open={!!report}
                busy={collect.busy}
                canSave={reception.canSave}
                onClose={reception.close}
                onSave={reception.save}
                extraActions={
                    <Button variant="outline" disabled={collect.busy} onClick={reception.export}>
                        Сохранить в файле
                    </Button>
                }
            >
                {report && (
                    <FalconReceptionDetails
                        report={report}
                        selected={reception.selected}
                        busy={collect.busy}
                        onToggleOwner={reception.toggleOwner}
                    />
                )}
            </ReceivedDataDialog>
        </>
    )
}
