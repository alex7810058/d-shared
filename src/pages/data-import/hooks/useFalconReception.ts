import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {toast} from 'sonner'

import {RequestContextChangedError} from '@/shared/api'

import {falconReceptionApi, type FalconDeviceSource} from '../api/falcon-reception'
import type {RouteTaskEntry} from '../model/types'
import {useFalconAcceptedReception} from './useFalconAcceptedReception'
import type {FalconCollectModel} from './useFalconCollect'

/** Выбирает источник Falcon и передаёт один результат чтения в обработку принятого набора. */
export function useFalconReception(
    collect: FalconCollectModel,
    active: boolean,
    savedRoute: RouteTaskEntry | undefined,
) {
    const [source, setSource] = useState<'device' | 'file'>('device')
    const [file, setFile] = useState<File | null>(null)
    const [saveFile, setSaveFile] = useState(true)
    const [autoUnpack, setAutoUnpack] = useState(true)
    const [interactive, setInteractive] = useState(true)
    const backupOnDevice = useRef(true)
    const [selection, setSelection] = useState<{
        target: typeof collect.target
        locations: string[]
        measureRouteId: number | undefined
    } | null>(null)
    const measureRouteId = savedRoute?.measureRouteId
    const target = collect.target
    const catalog = collect.routes.isError ? undefined : collect.routes.data?.routes
    const routes = useMemo(() => {
        if (
            !catalog ||
            selection?.target !== target ||
            selection?.measureRouteId !== measureRouteId
        )
            return []
        return catalog.filter(({routeLocation}) => selection?.locations.includes(routeLocation))
    }, [catalog, selection, target, measureRouteId])
    const device = useMemo(
        () =>
            target
                ? routes.map(({routeLocation, routeName}) => ({
                      label: routeName,
                      input: {
                          ...target,
                          routeLocation,
                          ...(routes.length === 1 && measureRouteId !== undefined
                              ? {measureRouteId}
                              : {}),
                      } satisfies FalconDeviceSource,
                  }))
                : [],
        [target, routes, measureRouteId],
    )
    const accepted = useFalconAcceptedReception(active, collect.idle)
    const activeContext = useMemo(
        () => (active ? {source, device} : null),
        [active, source, device],
    )
    const current = useRef(activeContext)
    useLayoutEffect(() => {
        current.current = activeContext
        return () => {
            current.current = null
        }
    }, [activeContext])

    function receive(selectedFile?: File) {
        const input = activeContext
        if (!input || (!selectedFile && !input.device.length)) return
        const isCurrent = () => current.current === input
        const fromOpd = selectedFile?.name.toLowerCase().endsWith('.opd') ?? false
        const hubUid = collect.connection.discovery?.hubUid || collect.connection.requestedHubUid
        const backup = !fromOpd && (selectedFile ? backupOnDevice.current : saveFile)
        const automatic = !fromOpd && autoUnpack && !interactive
        const work = selectedFile
            ? [
                  {
                      label: selectedFile.name,
                      read: () =>
                          falconReceptionApi.receiveFromFile(selectedFile, hubUid, isCurrent),
                  },
              ]
            : input.device.map(({label, input: deviceSource}) => ({
                  label,
                  read: () => falconReceptionApi.receiveFromDevice(deviceSource, isCurrent),
              }))

        async function readNext(index: number) {
            const item = work[index]
            if (!item || !isCurrent()) return
            const id = toast.loading('Чтение измерений Falcon…')
            const next = index + 1 < work.length ? () => readNext(index + 1) : undefined
            try {
                const report = await item.read()
                if (!isCurrent()) {
                    void falconReceptionApi.release(report.receptionId)
                    return void toast.dismiss(id)
                }
                if (!report.measurementCount)
                    toast.warning('В источнике Falcon нет измерений', {id})
                else if (report.status === 'AGGREGATE_BINDING_REQUIRED')
                    toast.warning('Не удалось определить агрегаты для всех измерений', {id})
                else toast.dismiss(id)
                await accepted.accept(report, item.label, {backup, fromOpd, automatic}, next)
            } catch (error) {
                if (error instanceof RequestContextChangedError || !isCurrent()) toast.dismiss(id)
                else {
                    toast.error(
                        selectedFile
                            ? 'Не удалось прочитать файл Falcon'
                            : 'Не удалось прочитать измерения Falcon',
                        {id, description: next || index > 0 ? item.label : undefined},
                    )
                    await next?.()
                }
            }
        }

        accepted.run(async () => {
            accepted.discard()
            if (!selectedFile) backupOnDevice.current = saveFile
            await readNext(0)
        })
    }

    return {
        ...accepted,
        routes,
        source,
        fileName: file?.name,
        saveFile,
        autoUnpack,
        interactive,
        setSaveFile,
        setAutoUnpack,
        setInteractive,
        changeSource: (next: 'device' | 'file') => {
            accepted.discard()
            setFile(null)
            setSource(next)
        },
        selectRoute: (location: string) => {
            accepted.discard()
            setSelection({target, locations: [location], measureRouteId})
        },
        toggleRoute: (location: string, checked: boolean) => {
            accepted.discard()
            const locations = routes.map(({routeLocation}) => routeLocation)
            setSelection({
                target,
                measureRouteId,
                locations: checked
                    ? [...locations, location]
                    : locations.filter((selected) => selected !== location),
            })
        },
        selectFile: (value: File) => {
            setFile(value)
            if (value.name.toLowerCase().endsWith('.opd')) receive(value)
            else accepted.discard()
        },
        canReceive:
            active &&
            !collect.busy &&
            (source === 'file'
                ? !!file && !accepted.canOpenFile
                : !!device.length && !collect.routes.isFetching),
        receive: () => {
            if (source === 'device') receive()
            else if (file) receive(file)
        },
    }
}
