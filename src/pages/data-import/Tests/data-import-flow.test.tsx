import {Blob as NodeBlob} from 'node:buffer'
import {createHash} from 'node:crypto'

import {act, render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {
    ApiResponseError,
    apiIfaces,
    apiMethods,
    diezApi,
    queryClient,
    queryKeys,
    RequestContextChangedError,
} from '@/shared/api'

import type {Std510LegacyUnpackReport} from '../api/std510-legacy-unpack'

vi.mock('@/shared/api/unit-list', () => ({
    getUnitList: async () => {
        const {equipmentRepository} =
            await import('@/features/equipment-tree/api/equipment-repository')
        return equipmentRepository.getUnits()
    },
}))
vi.mock('@/features/equipment-tree/api/equipment-dto-parser', async (importOriginal) => ({
    ...(await importOriginal()),
    parseUnitList: (data: unknown) => data,
}))
vi.mock('@/features/equipment-tree/utils/utils', async (importOriginal) => ({
    ...(await importOriginal()),
    parseEquipmentList: (data: unknown, kind: string) =>
        kind === 'unit' ? data : (data as unknown[]),
}))

vi.mock('@/features/equipment-tree/api/equipment-repository', () => ({
    equipmentRepository: {
        getPlacements: async () => [
            {
                id: 'placement:1',
                sourceId: '1',
                name: 'Завод',
                parentId: null,
                kind: 'placement',
                order: 0,
            },
        ],
        getUnits: async () => [
            {
                id: 'unit:12',
                sourceId: '12',
                unitId: 'U12',
                name: 'Насос',
                parentId: 'placement:1',
                kind: 'unit',
                order: 0,
            },
            {
                id: 'unit:13',
                sourceId: '13',
                unitId: 'U13',
                name: 'Вентилятор',
                parentId: 'placement:1',
                kind: 'unit',
                order: 1,
            },
        ],
    },
}))

const registry = [
    {
        id: 4,
        name: 'Прибор 500',
        physical_model: 'СТД-500',
        device_type: 'STD500',
        device_key: 'std:4',
        transport: 'USB',
    },
]
const applicationRegistry = [
    {deviceTypeCode: 16, deviceType: 'FALCON', displayName: 'Falcon', runtimeModelId: 16},
    {deviceTypeCode: 18, deviceType: 'STD3300', displayName: 'STD-3300', runtimeModelId: 18},
    {deviceTypeCode: 21, deviceType: 'STD500', displayName: 'STD-500', runtimeModelId: 21},
    {deviceTypeCode: 22, deviceType: 'STD510', displayName: 'STD-510', runtimeModelId: null},
]
let applicationDevices: () => Promise<unknown>
let devices: () => Promise<unknown>
let capabilities: () => Promise<unknown>
let std500Bindings: unknown[]
let std500DiscoveryReady: Promise<void>
let std500ApplyFailure: string | undefined
let std500ReadFailure: string | undefined
let std500FileReceptionSupported: boolean
let std500UsbDiscoveryUnreachable: boolean
let std3300Outcome: 'saved' | 'existing' | 'empty' | 'readback-failed' | 'error'
let std3300InventoryError: string | null
let std3300Composed: boolean
let std3300PreviewSupported: boolean
let std3300PacketSupported: boolean
let std3300ArchiveReplacementSupported: boolean
let std3300ReplacementOffer: boolean
let std3300UnassignedRecord: number | undefined
let std3300UnknownApplyRecord: number | undefined
let std3300UnknownApplyAttempted: boolean
let std3300UnavailablePreview: 'all' | 'first' | 'missing' | undefined
let std3300ResponseReady: Promise<void>
let complete510: boolean
let exactReadback510: boolean
let written510: boolean
let std510PreviewPages: Map<number, Partial<Std510LegacyUnpackReport>>
let std510AutomaticUnpackSupported: boolean
let std510FileReceptionSupported: boolean
let std510UsbDiscoveryUnreachable: boolean
const std510FileUploadId = 'c0cb5bd3-9259-481d-b8cc-01bfd28dc103'
let falconDeleteWait: Promise<void> | undefined
let falconDeleted: string[]
let falconDeleteFailure: string | undefined
let falconWriteFailed: boolean
let falconWriteWait: Promise<void> | undefined
let falconHasContours: boolean
let falconSaveExpired: boolean
let falconHasSecondOwner: boolean
let falconHasManyRecords: boolean
let falconExportSuccess: boolean
let falconUploadName: string | undefined
let falconExportReleaseReady: Promise<void>
let falconMeasurementState: 'IMPORT_READY' | 'NO_MEASUREMENTS' | 'AGGREGATE_BINDING_REQUIRED'
const captureSha = 'A'.repeat(64)
const std500BatchId = '39a36aac-7c9c-4649-a5e8-445785644cbe'
const std500FileUploadId = '9bb6de2a-9782-42de-86e7-e4157370c300'
const targetSha = 'B'.repeat(64)
const std3300PacketId = 'c41f0e2e-6e32-4e16-a4cc-bcc2cca2d3f0'
const std3300PreviewToken = '39a36aac-7c9c-4649-a5e8-445785644cbd'
const std3300ComposedPreviewToken = '39a36aac-7c9c-4649-a5e8-445785644cbc'
const std3300PreviewRecord = {
    sourceUnitId: 'НАСОС',
    pointNo: 1,
    acsType: 2,
    acsMode: 1,
    direction: 2,
    units: 1,
    scale: 0,
    input: 8,
    size: 1024,
    upperFreq: 800,
    filterFreq: 2.5,
    numAvg: 1,
    gainCode: 0,
}
const std510SavedRecord = {
    sourceKey: 'one',
    source: {unitId: 'NASOS', pointNo: 1, directionCode: 1},
    proposedTarget: {uid: 12, unitId: 'NASOS', pointNo: 1, directionCode: 1},
    status: 'SAVED',
    reason: null,
    targetIssue: null,
    conflict: null,
    deviceCivilTime: '2026-12-02T10:00:00',
    sourceRouteNumber: -1,
    sourcePointIndex: 0,
    sourceReadMode: 'direct',
    functionTypeCode: 2,
    measurementModeCode: 1,
    unitsCode: 1,
} satisfies Std510LegacyUnpackReport['records'][number]
const std500Binding = {
    uid: 12,
    measureRouteId: 8,
    deviceType: 'STD500',
    deviceKey: '787',
    lastUploadedRouteNumber: 0,
    canonicalSemanticSha256: targetSha,
}
const falconReceptionMethod = apiMethods.falconReceptionRequest
const falconReceptionId = 'c'.repeat(32)
const falconUploadToken = 'd'.repeat(32)
const contourPreviewSha = 'C'.repeat(64)
const falconTarget = {hubUid: 'falcon-hub', collectPath: 'D:/Collect'}
const falconRoute = {routeLocation: 'PS/B1/RT404', routeName: 'Обход Falcon'}
const otherFalconRoute = {routeLocation: 'PS/B1/RT90', routeName: 'Другой маршрут'}
const otherFalconReceptionId = 'e'.repeat(32)
const falconPreview = {
    deviceType: 'Falcon',
    ...falconTarget,
    routeLocation: falconRoute.routeLocation,
    previewSha256: captureSha,
    measurementCount: 3,
    spectrumCount: 1,
    signalCount: 1,
    scalarCount: 1,
    boundMeasurementCount: 3,
    routeFunctionBoundCount: 0,
    owners: [
        {
            sourceAggregate: 'NASOS',
            uid: 12,
            unitId: 'NASOS',
            status: 'MATCHED',
            measurementCount: 3,
        },
    ],
}
const routers: ReturnType<typeof createMemoryRouter>[] = []
const commands: {method: string; data?: unknown}[] = []

beforeEach(() => {
    std510AutomaticUnpackSupported = false
    std510FileReceptionSupported = false
    std510UsbDiscoveryUnreachable = false
    std500DiscoveryReady = Promise.resolve()
    std500ApplyFailure = undefined
    std500ReadFailure = undefined
    std500FileReceptionSupported = false
    std500UsbDiscoveryUnreachable = false
    std3300Outcome = 'saved'
    std3300InventoryError = null
    std3300Composed = false
    std3300PreviewSupported = false
    std3300PacketSupported = false
    std3300ArchiveReplacementSupported = false
    std3300ReplacementOffer = false
    std3300UnassignedRecord = undefined
    std3300UnknownApplyRecord = undefined
    std3300UnknownApplyAttempted = false
    std3300UnavailablePreview = undefined
    std3300ResponseReady = Promise.resolve()
    std500Bindings = [
        std500Binding,
        {...std500Binding, measureRouteId: 9, lastUploadedRouteNumber: null},
    ]
    complete510 = true
    exactReadback510 = true
    written510 = false
    std510PreviewPages = new Map()
    falconDeleteWait = undefined
    falconDeleted = []
    falconDeleteFailure = undefined
    falconWriteFailed = false
    falconWriteWait = undefined
    falconHasContours = false
    falconSaveExpired = false
    falconHasSecondOwner = false
    falconHasManyRecords = false
    falconExportSuccess = false
    falconUploadName = undefined
    falconExportReleaseReady = Promise.resolve()
    falconMeasurementState = 'IMPORT_READY'
    applicationDevices = async () => applicationRegistry
    devices = async () => registry
    capabilities = async () => ({
        frontendApiContractVersion: 1,
        measureRouteAcquisitionSupported: true,
        routeBindingReadSupported: true,
    })
    vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
        commands.push(command)
        const routeBinding =
            (command.data as {measureRouteId?: number} | undefined)?.measureRouteId === 8
                ? {
                      measureRouteId: 8,
                      unitUid: 12,
                      unitId: 'NASOS',
                      persistedRouteFingerprint: targetSha,
                      bindings: [
                          {sourceKey: 'falcon-spectrum', routeFunctionId: 1981763362},
                          {sourceKey: 'falcon-signal', routeFunctionId: 1981763363},
                          {sourceKey: 'falcon-scalar', routeFunctionId: 1981763364},
                      ],
                  }
                : undefined
        const capture = falconHasContours
            ? {
                  ...falconPreview,
                  contourCount: 2,
                  measurementCount: 5,
                  boundMeasurementCount: 5,
                  owners: [{...falconPreview.owners[0], measurementCount: 5}],
                  previewSha256: contourPreviewSha,
              }
            : falconHasManyRecords
              ? {
                    ...falconPreview,
                    measurementCount: 52,
                    spectrumCount: 51,
                    signalCount: 0,
                    boundMeasurementCount: 52,
                }
              : falconPreview
        switch (command.method) {
            case apiMethods.falconCollectDiscoveryRequest:
                return parse({
                    deviceType: 'Falcon',
                    hubUid: falconTarget.hubUid,
                    collectPath: null,
                    connectionStatus: 'MULTIPLE_COLLECT_PATHS',
                    candidatePaths: ['E:/Collect', falconTarget.collectPath],
                })
            case apiMethods.falconCollectSelectRequest:
                return parse({deviceType: 'Falcon', ...falconTarget})
            case apiMethods.falconModelRouteListRequest:
                return parse({
                    deviceType: 'Falcon',
                    ...falconTarget,
                    status: falconDeleted.length === 2 ? 'NO_DATA' : 'OK',
                    routes: [otherFalconRoute, falconRoute].filter(
                        (route) => !falconDeleted.includes(route.routeLocation),
                    ),
                })
            case apiMethods.falconModelRouteDeleteRequest: {
                const {routeLocation} = command.data as {routeLocation: string}
                if (falconDeleteWait) await falconDeleteWait
                if (routeLocation === falconDeleteFailure) throw new Error('test-failure')
                const route = [otherFalconRoute, falconRoute].find(
                    (item) => item.routeLocation === routeLocation,
                )!
                falconDeleted.push(routeLocation)
                return parse({
                    deviceType: 'Falcon',
                    ...falconTarget,
                    status: 'DELETED',
                    ...route,
                    xmlFileName: 'route.xml',
                })
            }
            case apiMethods.falconModelRouteExportRequest:
                return parse({
                    deviceType: 'Falcon',
                    hubUid: 'test-hub',
                    status: 'EXPORTED',
                    measureRouteId: 8,
                    fileName: 'Falcon-8.zld',
                    exportToken: 'a'.repeat(32),
                    byteCount: 3,
                    sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
                    chunkSize: 131072,
                })
            case apiMethods.falconModelArchiveChunkRequest:
                return parse({
                    deviceType: 'Falcon',
                    hubUid: 'test-hub',
                    exportToken: 'a'.repeat(32),
                    offset: 0,
                    byteCount: 3,
                    dataBase64: 'YWJj',
                    complete: true,
                })
            case apiMethods.falconModelArchiveReleaseRequest:
                return parse({
                    deviceType: 'Falcon',
                    hubUid: 'test-hub',
                    status: 'RELEASED',
                    exportToken: 'a'.repeat(32),
                })
            case apiMethods.falconModelRouteWriteRequest:
                if (falconWriteWait) {
                    await falconWriteWait
                    throw new RequestContextChangedError()
                }
                if (falconWriteFailed) throw new Error('Время ожидания истекло')
                return parse({
                    deviceType: 'Falcon',
                    ...falconTarget,
                    status: 'WRITTEN',
                    measureRouteId: 8,
                    routeLocation: falconRoute.routeLocation,
                })
            case falconReceptionMethod: {
                const data = command.data as {
                    fileName?: string
                    offset?: number
                    operation: string
                    selectedAggregates?: string[]
                    receptionId?: string
                    routeLocation?: string
                    uploadToken?: string
                }
                const receptionId =
                    data.receptionId ??
                    (data.routeLocation === otherFalconRoute.routeLocation
                        ? otherFalconReceptionId
                        : falconReceptionId)
                switch (data.operation) {
                    case 'uploadStart':
                        falconUploadName = data.fileName
                        return parse({
                            deviceType: 'Falcon',
                            status: 'UPLOAD_STARTED',
                            hubUid: falconTarget.hubUid,
                            uploadToken: falconUploadToken,
                            chunkSize: 131072,
                        })
                    case 'uploadChunk':
                        return parse({
                            deviceType: 'Falcon',
                            status: 'UPLOADED',
                            uploadToken: falconUploadToken,
                            nextOffset: 3,
                        })
                    case 'receive':
                        return parse({
                            ...capture,
                            routeLocation: data.routeLocation,
                            ...(data.uploadToken && {
                                archivePath: falconUploadName,
                                collectPath: undefined,
                                routeLocation: undefined,
                                sourceFormat: falconUploadName?.endsWith('.opd')
                                    ? 'native-opd-manager-409'
                                    : 'native-zdl-RTxxx-batch',
                            }),
                            receptionId,
                            expiresAt: new Date(Date.now() + 60_000).toISOString(),
                            routeBinding: falconHasContours ? undefined : routeBinding,
                            routeFunctionBoundCount: 0,
                            ...(falconMeasurementState === 'NO_MEASUREMENTS' && {
                                measurementCount: 0,
                                spectrumCount: 0,
                                signalCount: 0,
                                scalarCount: 0,
                                boundMeasurementCount: 0,
                                owners: [],
                            }),
                            ...(falconMeasurementState === 'AGGREGATE_BINDING_REQUIRED' && {
                                boundMeasurementCount: falconHasSecondOwner ? 1 : 0,
                                owners: [
                                    {
                                        sourceAggregate: 'NASOS',
                                        uid: null,
                                        unitId: null,
                                        status: 'NOT_FOUND',
                                        measurementCount: 3,
                                    },
                                ],
                            }),
                            ...(falconHasSecondOwner && {
                                owners: [
                                    {
                                        ...capture.owners[0],
                                        ...(falconMeasurementState ===
                                            'AGGREGATE_BINDING_REQUIRED' && {
                                            uid: null,
                                            unitId: null,
                                            status: 'NOT_FOUND',
                                        }),
                                        measurementCount: capture.measurementCount - 1,
                                    },
                                    {
                                        sourceAggregate: 'MOTOR',
                                        uid: 13,
                                        unitId: 'MOTOR',
                                        status: 'MATCHED',
                                        measurementCount: 1,
                                    },
                                ],
                            }),
                            status: falconMeasurementState,
                            databaseWrite: false,
                        })
                    case 'records': {
                        const offset = data.offset ?? 0
                        const selected = data.selectedAggregates
                        const records = Array.from(
                            {length: capture.measurementCount},
                            (_, index) => ({
                                sourceKey: 'falcon:' + index,
                                sourceAggregate:
                                    falconHasSecondOwner && index === capture.measurementCount - 1
                                        ? 'MOTOR'
                                        : 'NASOS',
                                pointNo: falconHasContours && index >= 3 ? index : index ? 1 : 0,
                                directionCode: index ? 1 : 8,
                                functionTypeCode:
                                    falconHasContours && index >= 3 ? 4 : index ? 1 : 3,
                                measurementModeCode:
                                    falconHasContours && index >= 3 ? 31 : index ? 1 : 22,
                                unitsCode: falconHasContours && index >= 3 ? -1 : index ? 1 : 11,
                                upperFrequencyHz:
                                    falconHasContours && index >= 3 ? 0 : index ? 1000 : 0,
                                measurementTime: '2026-12-08T15:30:00',
                                sampleSize: falconHasContours && index >= 3 ? 13 : index ? 256 : 1,
                                scalarValue: index ? null : 12.5,
                            }),
                        ).filter((record) => !selected || selected.includes(record.sourceAggregate))
                        return parse({
                            deviceType: 'Falcon',
                            receptionId,
                            offset,
                            measurementCount: records.length,
                            records: records.slice(offset, offset + 50),
                        })
                    }
                    case 'save': {
                        if (falconSaveExpired)
                            throw new ApiResponseError('FALCON_RECEPTION_UNAVAILABLE')
                        const measurementCount =
                            data.selectedAggregates?.[0] === 'MOTOR' ? 1 : capture.measurementCount
                        return parse({
                            deviceType: 'Falcon',
                            status: 'IMPORTED',
                            receptionId,
                            databaseWrite: true,
                            measurementCount,
                            insertedCount: measurementCount,
                            existingCount: 0,
                            readbackCount: measurementCount,
                        })
                    }
                    case 'export':
                        if (!falconExportSuccess) throw new Error('В тесте запись файла недоступна')
                        return parse({
                            deviceType: 'Falcon',
                            status: 'EXPORTED',
                            receptionId,
                            fileName: 'falcon_2026_1208_1530.opd',
                            exportToken: falconUploadToken,
                            byteCount: 3,
                            sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
                            chunkSize: 131072,
                        })
                    case 'exportChunk':
                        return parse({
                            deviceType: 'Falcon',
                            receptionId,
                            exportToken: falconUploadToken,
                            offset: 0,
                            byteCount: 3,
                            dataBase64: 'YWJj',
                            complete: true,
                        })
                    case 'exportRelease':
                        await falconExportReleaseReady
                        return parse(null)
                    default:
                        return parse(null)
                }
            }
            case apiMethods.getStdFileReceptionCapabilities:
                return parse({std500: std500FileReceptionSupported, std3300: false})
            case apiMethods.getStd510ReceptionCapabilities:
                return parse({
                    automaticUnpackSupported: std510AutomaticUnpackSupported,
                    fileReceptionSupported: std510FileReceptionSupported,
                })
            case apiMethods.std510ModelUsbDiscoveryRequest:
                if (std510UsbDiscoveryUnreachable) throw new Error('Runtime Hub недоступен')
                return parse({
                    deviceType: 'STD510',
                    deviceModelId: 22,
                    deviceModel: 'STD-510',
                    automaticUnpackSupported: std510AutomaticUnpackSupported,
                    connectionStatus: 'CONNECTED',
                    usbConnected: true,
                    usbExchangeReady: true,
                    modelVerifiedByOpcode0: true,
                    usbDevicePath: 'internal-usb-path',
                    exchangeAddress: null,
                    hubUid: 'test-hub',
                    failureCode: null,
                    deviceWritePerformed: false,
                    databaseWritePerformed: false,
                })
            case apiMethods.std3300RouteInventoryRequest:
                if (std3300InventoryError)
                    return parse({
                        isSuccess: false,
                        deviceType: 'STD3300',
                        deviceKey: 'std:3300',
                        blockReasons: [std3300InventoryError],
                        deviceReport: null,
                    })
                return parse({
                    isSuccess: true,
                    deviceType: 'STD3300',
                    deviceKey: 'std:3300',
                    blockReasons: [],
                    deviceReport: {
                        isSuccess: true,
                        deviceRouteInventory: [
                            [-1, 'OffRoute', '[OFF_ROUTE]', captureSha],
                            [2, 'NormalRoute', 'Обход прибора', captureSha],
                            [3, 'NormalRoute', 'Контрольный', targetSha],
                        ].map(
                            ([
                                sourceRouteNumber,
                                kind,
                                sourceRouteName,
                                routeInfoSemanticSha256,
                            ]) => ({
                                sourceRouteNumber,
                                kind,
                                sourceRouteName,
                                pointCount: 2,
                                measuredPointCount: 2,
                                routeInfoSemanticSha256,
                            }),
                        ),
                    },
                })
            case apiMethods.std3300DeviceReceptionRequest: {
                const {routeGuards, persist, stage} = command.data as {
                    routeGuards: {sourceRouteNumber: number}[]
                    persist: boolean
                    stage?: boolean
                }
                const empty = std3300Outcome === 'empty'
                const partial = std3300Outcome === 'readback-failed'
                const failed = std3300Outcome === 'error'
                await std3300ResponseReady
                const slots = routeGuards.map(({sourceRouteNumber}) => sourceRouteNumber)
                const includePreview = std3300PreviewSupported || (std3300PacketSupported && stage)
                const groups = includePreview ? slots.map((slot) => [slot]) : [slots]
                return parse({
                    deviceType: 'STD3300',
                    ...(stage && std3300PacketSupported
                        ? {
                              packet: {
                                  batchId: std3300PacketId,
                                  recordCount: slots.length,
                                  partCount: slots.length,
                                  expiresAt: '2026-12-08T15:00:00Z',
                                  preview: slots.map((slot) => ({
                                      token:
                                          slot === 3
                                              ? std3300ComposedPreviewToken
                                              : std3300PreviewToken,
                                      recordCount: 1,
                                  })),
                              },
                          }
                        : {}),
                    deviceKey: 'std:3300',
                    hubUid: 'hub-3300',
                    ...(std3300UnavailablePreview === 'missing' ? {previewIncomplete: true} : {}),
                    persistRequested: persist,
                    results: groups.map((sourceRouteNumbers) => ({
                        sourceRouteNumbers,
                        state: failed
                            ? 'error'
                            : !persist
                              ? 'read'
                              : partial
                                ? 'partial'
                                : std3300Outcome,
                        measuredPointCount: empty || failed ? 0 : 2,
                        writePerformed: persist && (std3300Outcome === 'saved' || partial),
                        blockReasons: failed ? ['Прибор не ответил.'] : [],
                        ...(includePreview &&
                        !empty &&
                        !failed &&
                        std3300UnavailablePreview !== 'missing'
                            ? {
                                  preview: {
                                      token:
                                          sourceRouteNumbers[0] === 3
                                              ? std3300ComposedPreviewToken
                                              : std3300PreviewToken,
                                      recordCount: 1,
                                  },
                              }
                            : {}),
                        ...(std3300Composed
                            ? {
                                  points: [
                                      {
                                          sourcePointNumber: 0,
                                          uid: 12,
                                          measureRouteId: 8,
                                          routeItemId: 81,
                                          state: 'saved',
                                      },
                                      {
                                          sourcePointNumber: 1,
                                          uid: 13,
                                          measureRouteId: 9,
                                          routeItemId: null,
                                          state: 'saved',
                                      },
                                  ],
                              }
                            : {}),
                    })),
                })
            }
            case apiMethods.std3300ReceptionExportPageRequest: {
                const {batchId, partIndex, pageIndex} = command.data as {
                    batchId: string
                    partIndex: number
                    pageIndex: number
                }
                const bytes = Buffer.from([partIndex + 1])
                return parse({
                    batchId,
                    partIndex,
                    pageIndex,
                    byteCount: bytes.length,
                    pageCount: 1,
                    contentBase64: bytes.toString('base64'),
                    contentSha256: createHash('sha256').update(bytes).digest('hex'),
                    fileName: '2026_1208_1430.std',
                })
            }
            case apiMethods.std3300ReceptionUnpackRequest: {
                const {batchId, recordIndex, action, target, scope} = command.data as {
                    batchId: string
                    recordIndex?: number
                    action: 'inspect' | 'apply' | 'inspectInteractive' | 'applyInteractive'
                    target?: {uid: number; pointNo: number; direction: number}
                    scope?: 'aggregate' | 'record'
                }
                const inspect = action === 'inspect' || action === 'inspectInteractive'
                const replacement =
                    inspect && std3300ReplacementOffer && recordIndex === 0 && scope
                        ? {
                              scope,
                              count: scope === 'aggregate' ? 2 : 1,
                              time: '2026-12-09T10:00:00Z',
                              fingerprint: (scope === 'aggregate' ? 'a' : 'b').repeat(64),
                          }
                        : undefined
                const unassigned =
                    recordIndex === std3300UnassignedRecord && recordIndex !== undefined && !target
                const unknownApply =
                    !inspect &&
                    recordIndex !== undefined &&
                    recordIndex === std3300UnknownApplyRecord
                const exactAfterUnknown =
                    inspect &&
                    recordIndex !== undefined &&
                    recordIndex === std3300UnknownApplyRecord &&
                    std3300UnknownApplyAttempted
                if (unknownApply) std3300UnknownApplyAttempted = true
                return parse({
                    batchId,
                    recordIndex,
                    status: unknownApply
                        ? 'error'
                        : exactAfterUnknown
                          ? 'existing'
                          : unassigned
                            ? 'unassigned'
                            : inspect
                              ? 'ready'
                              : 'saved',
                    writePerformed: !unassigned && !inspect,
                    ...(replacement
                        ? {
                              replacement,
                              target: {uid: 12, unitId: 'МОТОР', pointNo: 1, direction: 1},
                          }
                        : {}),
                    reasons: unknownApply
                        ? ['Подтверждение записи потеряно.']
                        : unassigned
                          ? ['Не найден агрегат для записи.']
                          : [],
                })
            }
            case apiMethods.std3300ReceptionPreviewPageRequest: {
                const {token} = command.data as {token: string}
                if (
                    std3300UnavailablePreview === 'all' ||
                    (std3300UnavailablePreview === 'first' && token === std3300PreviewToken)
                )
                    throw new Error('Время хранения записей истекло.')
                return parse({
                    token,
                    offset: 0,
                    recordCount: 1,
                    records: [
                        token === std3300PreviewToken
                            ? std3300PreviewRecord
                            : {
                                  ...std3300PreviewRecord,
                                  sourceUnitId: 'МОТОР',
                                  acsType: 3,
                                  acsMode: 39,
                              },
                    ],
                })
            }
            case apiMethods.portableDeviceRouteAcquisitionRequest: {
                const saving = (command.data as {persist?: boolean}).persist === true
                return parse({
                    deviceType: 'STD510',
                    isSuccess: true,
                    canPersist: complete510,
                    writePerformed: false,
                    blockReasons: [],
                    deviceReport: {
                        captureSha256: captureSha,
                        targetSemanticSha256: targetSha,
                        configuredAcquisitionComplete: complete510,
                        partialNativeAcquisition: true,
                        expectedSignalCount: 6,
                        expectedScalarCount: 12,
                        ...(saving
                            ? {
                                  acceptanceComplete: true,
                                  vectorReadback: {exactCount: exactReadback510 ? 6 : 5},
                                  scalarReadback: {exactCount: 12},
                                  exactMirror27Count: 18,
                                  databaseWritePerformed: written510,
                              }
                            : {}),
                    },
                })
            }
            case 'getDevices':
                return parse(
                    await ((command.data as {scope?: string})?.scope === 'types'
                        ? applicationDevices()
                        : devices()),
                )
            case apiMethods.getList:
                if (command.iface === apiIfaces.deviceModel)
                    return parse([
                        {id: 11, name: 'Falcon'},
                        {id: 77, name: 'STD510'},
                    ])
                if (command.iface === apiIfaces.catalog)
                    return parse([{id: 5, type: 'route', name: 'Типы маршрутов'}])
                if (command.iface === apiIfaces.catalogItem)
                    return parse([{id: 1071, catalog_id: 5, name: 'Основной'}])
                throw new Error('Неожиданный интерфейс ' + command.iface)
            case apiMethods.getStd3300FrontendCapabilities:
                return parse({
                    frontendApiContractVersion: 2,
                    receptionPacketSupported: std3300PacketSupported,
                    receptionArchiveReplacementSupported: std3300ArchiveReplacementSupported,
                })
            case 'getStd500FrontendCapabilities':
                return parse(await capabilities())
            case apiMethods.portableDeviceDiscoveryRequest:
                if ((command.data as {deviceType?: string}).deviceType === 'STD3300')
                    return parse({
                        isSuccess: true,
                        deviceType: 'STD3300',
                        deviceModelId: '18',
                        deviceKey: 'std:3300',
                        deviceWriteCommandsSent: false,
                        deviceReport: {connectionStatus: 'READY'},
                    })
                await std500DiscoveryReady
                if (std500UsbDiscoveryUnreachable) throw new Error('Runtime Hub недоступен')
                return parse({IsSuccess: true, DeviceType: 'STD500', DeviceKey: '787'})
            case 'getMeasureRouteDeviceBindings':
                return parse(std500Bindings)
            case apiMethods.std500ModelReceptionPrepareRequest:
                if (std500ReadFailure)
                    return parse({isSuccess: false, blockReasons: [std500ReadFailure]})
                return parse({
                    isSuccess: true,
                    batchId: std500BatchId,
                    points: [
                        {
                            recordId: 'first',
                            pointName: 'Точка 1',
                            rms: 1.25,
                            actualScalarAcsMode: 21,
                        },
                        {
                            recordId: 'second',
                            pointName: 'Точка 2',
                            rms: 2.5,
                            actualScalarAcsMode: 26,
                        },
                    ],
                })
            case apiMethods.std500ModelReceptionApplyRequest:
                if (std500ApplyFailure) {
                    const failure = std500ApplyFailure
                    std500ApplyFailure = undefined
                    return parse({isSuccess: false, blockReasons: [failure]})
                }
                return parse({isSuccess: true, persistencePerformed: true})
            case apiMethods.std500ModelReceptionDecideRequest: {
                const {action, recordId} = command.data as {action: string; recordId: string}
                const conflict = recordId === 'second'
                return parse({
                    isSuccess: true,
                    conflict,
                    planSha256: 'A'.repeat(64),
                    persistencePerformed: action === 'advance' && !conflict,
                    resolvedTarget: {uid: 12, unitId: 'Агрегат', pointNo: 1, directionCode: 1},
                })
            }
            case apiMethods.std500FileReceptionDecideRequest: {
                const {action} = command.data as {action: string}
                if (action === 'view')
                    return parse({
                        isSuccess: true,
                        points: [
                            {
                                recordId: '1',
                                aggregateName: 'Насос',
                                functionTypeCode: 2,
                                sampleCount: 2,
                            },
                        ],
                        nextOffset: null,
                    })
                return parse({
                    isSuccess: true,
                    conflict: false,
                    planSha256: captureSha,
                    persistencePerformed: action === 'save',
                    resolvedTarget: {uid: 12, unitId: 'Насос', pointNo: 1, directionCode: 1},
                })
            }
            case apiMethods.std500ModelReceptionExportRequest: {
                const {pageIndex} = command.data as {pageIndex: number}
                return parse({
                    isSuccess: true,
                    fileName: 'СТД-500.std',
                    byteCount: 65537,
                    pageCount: 2,
                    pageIndex,
                    contentBase64: pageIndex === 0 ? btoa('a'.repeat(65536)) : btoa('b'),
                    contentSha256:
                        '935bf57d7f52181f095c3a3484b68e542037e287f7cde4ffe8a32896d428a1b1',
                })
            }
            case 'std500ModelAcquireAndPersistRequest':
                if (std500ReadFailure)
                    return parse({isSuccess: false, blockReasons: [std500ReadFailure]})
                return parse({
                    isSuccess: true,
                    deviceType: 'STD500',
                    persistRequested: true,
                    writePerformed: true,
                    blockReasons: [],
                    selection: {uid: 12, measureRouteId: 8},
                    deviceReport: {
                        selectedRoute: {uid: 12, measureRouteId: 8},
                        points: [
                            {
                                pointName: 'Точка 1',
                                timestamp: '2026-09-24T10:11:58+00:00',
                                rms: 1.873374,
                                aggregateName: 'Насос',
                                fulcrumNo: 1,
                                direction: 'Vert',
                                mode: 'Rounded',
                                plannedMode: 'Ordinary',
                                modeMatchesPlan: false,
                                actualUnits: 'Accel',
                                plannedUnits: 'Speed',
                                unitsMatchPlan: false,
                                rawPayloadSha256: 'контрольная сумма',
                            },
                        ],
                        persistencePerformed: true,
                    },
                })
            case 'portableDeviceAcquisitionRequest':
                if ((command.data as {deviceType?: string}).deviceType === 'STD510') {
                    const request = (
                        command.data as {deviceRequest: {mode: string; includeSignal?: boolean}}
                    ).deviceRequest
                    return parse({
                        isSuccess: true,
                        deviceType: 'STD510',
                        blockReasons: [],
                        deviceReport:
                            request.mode === 'route-inventory-readonly-v1'
                                ? {
                                      success: true,
                                      routes: [
                                          {
                                              slot: 0,
                                              used: true,
                                              name: 'Маршрут прибора',
                                              measuredPoints: 1,
                                              routeIdentitySha256: targetSha,
                                          },
                                      ],
                                      unroutedPointCount: 2,
                                      unroutedIdentitySha256: targetSha,
                                  }
                                : {
                                      success: true,
                                      readOnly: true,
                                      persistencePerformed: false,
                                      snapshotSha256: captureSha,
                                      includeSignal: request.includeSignal,
                                  },
                    })
                }
                return parse({
                    isSuccess: true,
                    blockReasons: [],
                    deviceReport: {
                        readOnly: true,
                        persistencePerformed: false,
                        hasMeasurementPayload: true,
                        snapshotSha256: 'a'.repeat(64),
                        routedDataReplies: 2,
                        unroutedDataReplies: 1,
                        routedAttempts: [],
                        unroutedAttempts: [],
                    },
                })
            case apiMethods.std500FileReceptionRequest:
            case apiMethods.std510FileReceptionRequest: {
                const {operation} = command.data as {operation: string}
                const uploadId =
                    command.method === apiMethods.std500FileReceptionRequest
                        ? std500FileUploadId
                        : std510FileUploadId
                if (operation === 'uploadStart') return parse({uploadId, chunkSize: 65536})
                if (operation === 'uploadChunk') return parse({receivedBytes: 418})
                if (operation === 'finish')
                    return parse({hubUid: uploadId, snapshotSha256: captureSha})
                return parse({released: true})
            }
            case apiMethods.portableModelSourceLegacyUnpackRequest: {
                const input = command.data as {
                    hubUid: string
                    snapshotSha256: string
                    action: string
                    offset?: number
                }
                return parse({
                    deviceType: 'STD510',
                    hubUid: input.hubUid,
                    snapshotSha256: input.snapshotSha256,
                    previewSha256: targetSha,
                    status: 'COMPLETED',
                    sourceReadStatus: 'CAPTURE_PARTIAL',
                    unassignedFrameCount: 0,
                    measurementCount: 1,
                    unresolvedCount: 0,
                    skippedCount: 0,
                    recordScope: 'all',
                    totalRecords: 1,
                    offset: input.offset ?? 0,
                    limit: 100,
                    nextOffset: null,
                    databaseWrite: input.action === 'start',
                    excludedFrames: [],
                    revision: 1,
                    currentRecord: null,
                    currentRecordIndex: null,
                    date: '2026-12-02T10:00:00',
                    replacement: null,
                    savedCount: 1,
                    records: [std510SavedRecord],
                    ...(input.action === 'view' ? std510PreviewPages.get(input.offset ?? 0) : {}),
                })
            }
            case 'getMeasureRoutes': {
                const fan = (command.data as {uid: number}).uid === 13
                return parse([
                    {
                        id: fan ? 9 : 8,
                        uid: fan ? 13 : 12,
                        name: fan ? 'Маршрут вентилятора' : 'Маршрут замеров',
                        routeTypeId: 1071,
                        routeContractVersion: 5,
                        items: [{id: 81, measurementConfig: {deviceType: 'STD3300'}}],
                    },
                ])
            }
            case 'std500MeasureRouteBindingsRequest':
                return parse([{measureRouteId: 8, uid: 12, deviceKey: 'std:4'}])
            case 'std500ModelRouteUploadPrepareRequest':
                return parse({
                    isSuccess: true,
                    deviceType: 'STD500',
                    blockReasons: [],
                    deviceReport: {readOnly: true, deviceWriteCommandsSent: false},
                    selection: {
                        uid: 12,
                        measureRouteId: 8,
                        routeName: (command.data as {routeName: string}).routeName,
                    },
                    routeTaskPreview: {selectedRouteCount: 1, physicalPointCount: 1},
                    preparedArm: {
                        semanticSha256: 'A'.repeat(64),
                        opaqueArmToken: 'token',
                        operation: 'upload',
                    },
                })
            case 'std500ModelRouteUploadExecuteRequest':
                return parse({
                    isSuccess: true,
                    deviceType: 'STD500',
                    blockReasons: [],
                    deviceReport: {
                        status: 'Committed',
                        deviceCommitted: true,
                        databaseBindingUpdated: true,
                    },
                })
            default:
                throw new Error('Неожиданный запрос ' + command.method)
        }
    })
})

afterEach(() => {
    toast.dismiss()
    routers.splice(0).forEach((router) => router.dispose())
    useSessionStore.getState().clearSession()
    queryClient.removeQueries({queryKey: queryKeys.dataImport.exchangeCapabilities('STD500')})
    queryClient.removeQueries({queryKey: queryKeys.dataImport.std500Connection})
    queryClient.removeQueries({queryKey: queryKeys.dataImport.stdFileReceptionCapabilities})
    localStorage.clear()
    vi.restoreAllMocks()
    commands.length = 0
})

async function connectFalcon(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', {name: 'Проверить подключение'}))
    await user.click(await screen.findByRole('combobox', {name: 'Каталог Falcon'}))
    await user.click(await screen.findByRole('option', {name: falconTarget.collectPath}))
}

function falconCommands(operation: string) {
    return commands
        .filter(
            ({method, data}) =>
                method === falconReceptionMethod &&
                (data as {operation?: string})?.operation === operation,
        )
        .map(({data}) => data)
}

async function chooseFalconRoute(user: ReturnType<typeof userEvent.setup>) {
    const route = await screen.findByRole('checkbox', {
        name: `${falconRoute.routeName} · ${falconRoute.routeLocation}`,
    })
    await waitFor(() => expect(route).toBeEnabled())
    await user.click(route)
}

async function previewFalcon(user: ReturnType<typeof userEvent.setup>, backup = false) {
    if (!backup) await user.click(screen.getByRole('checkbox', {name: 'Сохранить в файле'}))
    const receive = screen.getByRole('button', {name: /^Приём$/})
    await waitFor(() => expect(receive).toBeEnabled())
    await user.click(receive)
    return screen.findByRole('dialog', {name: 'Полученные данные Falcon'})
}

const falconDeviceRouteMethods = new Set<string>([
    apiMethods.falconCollectDiscoveryRequest,
    apiMethods.falconCollectSelectRequest,
    apiMethods.falconModelRouteListRequest,
    apiMethods.falconModelRouteWriteRequest,
])

test('Falcon показывает список маршрутов и отменяет удаление без потери выбора', async () => {
    const user = userEvent.setup()
    open('/data-import?mode=routes&device=type:16&node=unit%3A12&route=8')
    await connectFalcon(user)
    const list = screen.getByRole('button', {name: 'Список маршрутов'})
    await waitFor(() => expect(list).toBeEnabled())
    const readCount = commands.filter(
        ({method}) => method === apiMethods.falconModelRouteListRequest,
    ).length
    await user.click(list)
    const dialog = await screen.findByRole('dialog', {name: 'Список маршрутов Falcon'})
    const first = await within(dialog).findByRole('checkbox', {name: /Другой маршрут/})
    const second = within(dialog).getByRole('checkbox', {name: /Обход Falcon/})
    expect(
        commands.filter(({method}) => method === apiMethods.falconModelRouteListRequest).length,
    ).toBeGreaterThan(readCount)
    await user.click(second)
    await user.click(first)
    await user.click(within(dialog).getByRole('button', {name: 'Удалить'}))
    const confirmation = screen.getByRole('dialog', {name: 'Удалить маршруты?'})
    expect(confirmation).toHaveTextContent('Другой маршрут')
    expect(confirmation).toHaveTextContent('Обход Falcon')
    expect(confirmation).toHaveTextContent(/все.*измерения/i)
    await user.click(within(confirmation).getByRole('button', {name: 'Отмена'}))
    expect(first).toBeChecked()
    expect(second).toBeChecked()
    expect(first.closest('tr')).toHaveAttribute('data-state', 'selected')
    expect(second.closest('tr')).toHaveAttribute('data-state', 'selected')
    expect(commands.some(({method}) => method === apiMethods.falconModelRouteDeleteRequest)).toBe(
        false,
    )
    await user.click(within(dialog).getByRole('button', {name: 'Закрыть'}))
    expect(screen.getByRole('button', {name: 'Прочитать каталог'})).toBeInTheDocument()
})

test.each([false, true])(
    'Falcon удаляет выбранные маршруты в порядке каталога и обновляет его (частичный сбой: %s)',
    async (partial) => {
        if (partial) falconDeleteFailure = otherFalconRoute.routeLocation
        const user = userEvent.setup()
        open('/data-import?mode=routes&device=type:16&node=unit%3A12&route=8')
        await connectFalcon(user)
        const list = screen.getByRole('button', {name: 'Список маршрутов'})
        await waitFor(() => expect(list).toBeEnabled())
        await user.click(list)
        const dialog = await screen.findByRole('dialog', {name: 'Список маршрутов Falcon'})
        await user.click(await within(dialog).findByRole('checkbox', {name: /Обход Falcon/}))
        await user.click(within(dialog).getByRole('checkbox', {name: /Другой маршрут/}))
        await user.click(within(dialog).getByRole('button', {name: 'Удалить'}))
        await user.click(
            within(screen.getByRole('dialog', {name: 'Удалить маршруты?'})).getByRole('button', {
                name: 'Удалить',
            }),
        )
        await waitFor(() =>
            expect(
                screen.queryByRole('dialog', {name: 'Список маршрутов Falcon'}),
            ).not.toBeInTheDocument(),
        )
        expect(
            commands
                .filter(({method}) => method === apiMethods.falconModelRouteDeleteRequest)
                .map(({data}) => (data as {routeLocation: string}).routeLocation),
        ).toEqual([otherFalconRoute.routeLocation, falconRoute.routeLocation])
        const toastMessage = partial
            ? 'Удаление подтверждено не для всех выбранных маршрутов'
            : 'Маршруты удалены из Falcon'
        expect(await screen.findByText(toastMessage)).toBeVisible()
        expect(
            screen.queryByText(
                `Нет подтверждения для: ${otherFalconRoute.routeName} (${otherFalconRoute.routeLocation}).`,
            ) !== null,
        ).toBe(partial)
        const contents =
            screen.queryByRole('table', {name: 'Маршруты в анализаторе'})?.textContent ?? ''
        expect(contents.includes(otherFalconRoute.routeName)).toBe(partial)
        expect(contents).not.toContain(falconRoute.routeName)
        expect(screen.getByRole('checkbox', {name: 'В файл *.zld'})).not.toBeChecked()
    },
)

test('Falcon прекращает пакет удаления при завершении сессии', async () => {
    let finish!: () => void
    falconDeleteWait = new Promise((resolve) => {
        finish = resolve
    })
    const user = userEvent.setup()
    open('/data-import?mode=routes&device=type:16&node=unit%3A12&route=8')
    await connectFalcon(user)
    const list = screen.getByRole('button', {name: 'Список маршрутов'})
    await waitFor(() => expect(list).toBeEnabled())
    await user.click(list)
    const dialog = await screen.findByRole('dialog', {name: 'Список маршрутов Falcon'})
    await user.click(await within(dialog).findByRole('checkbox', {name: /Другой маршрут/}))
    await user.click(within(dialog).getByRole('checkbox', {name: /Обход Falcon/}))
    await user.click(within(dialog).getByRole('button', {name: 'Удалить'}))
    await user.click(
        within(screen.getByRole('dialog', {name: 'Удалить маршруты?'})).getByRole('button', {
            name: 'Удалить',
        }),
    )
    await waitFor(() =>
        expect(
            commands.filter(({method}) => method === apiMethods.falconModelRouteDeleteRequest),
        ).toHaveLength(1),
    )
    await act(async () => {
        useSessionStore.getState().clearSession()
        finish()
    })
    expect(
        commands.filter(({method}) => method === apiMethods.falconModelRouteDeleteRequest),
    ).toHaveLength(1)
})

function falconMrsFile(contents: string | ArrayBuffer) {
    const bytes =
        typeof contents === 'string'
            ? Uint8Array.from(
                  Array.from(contents, (char) => {
                      const c = char.charCodeAt(0)
                      return c >= 0x410 && c <= 0x44f ? c - 0x350 : c
                  }),
              )
            : new Uint8Array(contents)
    const file = new File([bytes], 'Состав.mrs')
    Object.assign(file, {arrayBuffer: async () => bytes.buffer})
    return file
}

test('Falcon загружает ручной CP1251 .mrs и повторно сохраняет имя и порядок маршрутов', async () => {
    type Desktop = NonNullable<Window['desktop']>
    const save = vi.fn<NonNullable<Desktop['saveRouteTaskFile']>>().mockResolvedValue(true)
    const previousDesktop = window.desktop
    window.desktop = {
        getNatsServer: vi.fn<Desktop['getNatsServer']>(),
        getNatsAuth: vi.fn<Desktop['getNatsAuth']>(),
        saveRouteTaskFile: save,
    }
    try {
        const user = userEvent.setup()
        open('/data-import?mode=routes&device=type:16&node=unit%3A12&route=8')
        await user.click(await screen.findByRole('button', {name: 'Загрузить .mrs'}))
        await user.upload(
            screen.getByLabelText('Выбрать файл состава Falcon'),
            falconMrsFile('Обход;U13 - Fan<0>;U12 - Pump<0>;'),
        )
        await waitFor(() =>
            expect(
                screen.getByRole('textbox', {name: 'Название маршрута анализатора'}),
            ).toHaveValue('Обход'),
        )
        const rows = within(screen.getByRole('table', {name: 'Состав маршрута'})).getAllByRole(
            'row',
        )
        expect(rows[1]).toHaveTextContent('Вентилятор')
        expect(rows[2]).toHaveTextContent('Насос')
        await user.click(screen.getByRole('button', {name: 'Сохранить .mrs'}))
        await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
        const saved = save.mock.calls[0]![0]
        expect(saved.fileName).toBe('Обход.mrs')
        const data = new TextDecoder('windows-1251').decode(saved.bytes)
        expect(data).toMatch(/^Обход;U13 - Вентилятор<0 тип Основной>;U12 - Насос<0 тип Основной>;/)
        expect(data.indexOf('"uid":13')).toBeLessThan(data.indexOf('"uid":12'))
        const name = screen.getByRole('textbox', {name: 'Название маршрута анализатора'})
        await user.clear(name)
        await user.type(name, 'Изменённый черновик')
        await user.click(screen.getByRole('button', {name: 'Загрузить .mrs'}))
        await user.click(
            within(screen.getByRole('dialog', {name: 'Заменить состав задания?'})).getByRole(
                'button',
                {name: 'Выбрать файл'},
            ),
        )
        await user.upload(
            screen.getByLabelText('Выбрать файл состава Falcon'),
            falconMrsFile(saved.bytes),
        )
        await waitFor(() => expect(name).toHaveValue('Обход'))
        const restored = within(screen.getByRole('table', {name: 'Состав маршрута'})).getAllByRole(
            'row',
        )
        expect(restored[1]).toHaveTextContent('Вентилятор')
        expect(restored[2]).toHaveTextContent('Насос')
        expect(
            commands.some(({method}) =>
                [
                    apiMethods.falconCollectDiscoveryRequest,
                    apiMethods.falconCollectSelectRequest,
                    apiMethods.falconModelRouteListRequest,
                    apiMethods.falconModelRouteWriteRequest,
                    apiMethods.falconModelRouteDeleteRequest,
                    apiMethods.falconModelRouteExportRequest,
                ].some((command) => command === method),
            ),
        ).toBe(false)
    } finally {
        window.desktop = previousDesktop
    }
})

test('Falcon сохраняет черновик при отмене и открывает файл с КД', async () => {
    const user = userEvent.setup()
    open('/data-import?mode=routes&device=type:16&node=unit%3A12&route=8')
    await addRoute()
    const name = screen.getByRole('textbox', {name: 'Название маршрута анализатора'})
    await user.clear(name)
    await user.type(name, 'Черновик')
    await user.click(screen.getByRole('button', {name: 'Загрузить .mrs'}))
    let confirm = screen.getByRole('dialog', {name: 'Заменить состав задания?'})
    await user.click(within(confirm).getByRole('button', {name: 'Отмена'}))
    expect(name).toHaveValue('Черновик')
    await user.click(screen.getByRole('button', {name: 'Загрузить .mrs'}))
    confirm = screen.getByRole('dialog', {name: 'Заменить состав задания?'})
    await user.click(within(confirm).getByRole('button', {name: 'Выбрать файл'}))
    await user.upload(
        screen.getByLabelText('Выбрать файл состава Falcon'),
        falconMrsFile('Задание;U12 - Pump<0>;U13 - Fan<3 тип КД-оп1:13>#1;'),
    )
    expect(await screen.findByText('Состав задания загружен')).toBeVisible()
    expect(name).toHaveValue('Задание')
    expect(
        within(screen.getByRole('table', {name: 'Состав маршрута'})).getAllByRole('row'),
    ).toHaveLength(3)
    expect(screen.getByText('КД опоры №1')).toBeVisible()
})

test('Falcon отправляет маршрут и контур одним заданием', async () => {
    const user = userEvent.setup()
    open('/data-import?mode=routes&device=type:16&node=unit%3A12&route=8')
    await addRoute()
    await user.click(screen.getByRole('tab', {name: 'Контурная диаграмма'}))
    await user.click(screen.getByRole('tab', {name: 'Опора'}))
    const point = screen.getByRole('spinbutton', {name: 'Номер опоры'})
    await user.clear(point)
    await user.type(point, '2')
    await user.click(screen.getByRole('button', {name: 'Добавить контур'}))
    expect(screen.getByText('КД опоры №2')).toBeVisible()
    expect(screen.getByRole('combobox', {name: 'Маршрут для приёма'})).toBeVisible()
    await connectFalcon(user)
    await user.click(screen.getByRole('button', {name: 'Маршрут в анализатор'}))
    const confirmation = await screen.findByRole('dialog', {name: 'Записать маршрут в Falcon?'})
    await user.click(within(confirmation).getByRole('button', {name: 'Записать маршрут'}))
    await waitFor(() =>
        expect(commands).toContainEqual(
            expect.objectContaining({
                method: apiMethods.falconModelRouteWriteRequest,
                data: {
                    ...falconTarget,
                    items: [
                        {kind: 'route', unitUid: 12, measureRouteId: 8},
                        {kind: 'contour', unitUid: 12, mode: 31, pointNo: 2},
                    ],
                    settings: {routeName: 'Маршрут'},
                },
            }),
        ),
    )
})

test('Falcon переключает запись маршрута в файл без подключения Collect', async () => {
    const user = userEvent.setup()
    open('/data-import?mode=routes&device=type:16&node=unit%3A12&route=8')
    await addRoute()
    const mode = screen.getByRole('checkbox', {name: 'В файл *.zld'})
    expect(mode).not.toBeChecked()
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
    await user.click(mode)
    expect(screen.queryByRole('button', {name: 'Маршрут в анализатор'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Маршрут в файл'})).toBeEnabled()
    expect(commands.some(({method}) => falconDeviceRouteMethods.has(method))).toBe(false)
    await user.click(mode)
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
    expect(screen.queryByRole('button', {name: 'Маршрут в файл'})).not.toBeInTheDocument()
})

test('Falcon блокирует запись и экспорт при некорректном имени из .mrs', async () => {
    const user = userEvent.setup()
    open('/data-import?mode=routes&device=type:16&node=unit%3A12&route=8')
    await connectFalcon(user)
    await user.click(screen.getByRole('button', {name: 'Загрузить .mrs'}))
    const data = JSON.stringify({
        name: 'Обход\tFalcon',
        routes: [{uid: 12, unitCode: 'U12', measureRouteId: 8}],
    })
    await user.upload(
        screen.getByLabelText('Выбрать файл состава Falcon'),
        falconMrsFile('Task;,DIEZRE-MRS/1:' + data),
    )
    await screen.findByText('Состав задания загружен')
    expect(await screen.findByText('Уберите табуляцию и переносы строк из названия.')).toBeVisible()
    const name = screen.getByRole('textbox', {name: 'Название маршрута анализатора'})
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
    const mode = screen.getByRole('checkbox', {name: 'В файл *.zld'})
    await user.click(mode)
    expect(screen.getByRole('button', {name: 'Маршрут в файл'})).toBeDisabled()
    expect(
        commands.some(
            ({method}) =>
                method === apiMethods.falconModelRouteWriteRequest ||
                method === apiMethods.falconModelRouteExportRequest,
        ),
    ).toBe(false)
    await user.clear(name)
    await user.type(name, 'Обход Falcon')
    expect(screen.getByRole('button', {name: 'Маршрут в файл'})).toBeEnabled()
    await user.click(mode)
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeEnabled()
})

test('Falcon скачивает задание .zld под выбранным именем без Collect', async () => {
    const createObjectURL = vi.fn<typeof URL.createObjectURL>(() => 'blob:falcon-route')
    const clicks: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
    ) {
        clicks.push(this.download)
    })
    vi.stubGlobal(
        'URL',
        class extends URL {
            static createObjectURL = createObjectURL
            static revokeObjectURL = vi.fn<typeof URL.revokeObjectURL>()
        },
    )
    try {
        const user = userEvent.setup()
        open('/data-import?mode=routes&device=type:16&node=unit%3A12&route=8')
        await addRoute()
        const name = screen.getByRole('textbox', {name: 'Название маршрута анализатора'})
        await user.clear(name)
        await user.type(name, 'Обход Falcon')
        await user.click(screen.getByRole('checkbox', {name: 'В файл *.zld'}))
        await user.click(screen.getByRole('button', {name: 'Маршрут в файл'}))
        await waitFor(() => expect(clicks).toEqual(['Falcon-8.zld']))
        expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({size: 3}))
        expect(commands).toContainEqual(
            expect.objectContaining({
                method: apiMethods.falconModelRouteExportRequest,
                data: expect.objectContaining({
                    measureRouteId: 8,
                    settings: {routeName: 'Обход Falcon'},
                }),
            }),
        )
        expect(commands.some(({method}) => falconDeviceRouteMethods.has(method))).toBe(false)
        expect(
            screen.queryByRole('dialog', {name: 'Записать маршрут в Falcon?'}),
        ).not.toBeInTheDocument()
    } finally {
        vi.unstubAllGlobals()
    }
})

test('Falcon записывает выбранный маршрут и сохраняет полученные данные после подтверждения', async () => {
    const user = userEvent.setup()
    open('/data-import?mode=routes&device=type:16&node=unit%3A12&route=8')
    await addRoute()
    await connectFalcon(user)
    const send = screen.getByRole('button', {name: 'Маршрут в анализатор'})
    await waitFor(() => expect(send).toBeEnabled())
    await user.click(send)
    const confirmation = await screen.findByRole('dialog', {name: 'Записать маршрут в Falcon?'})
    expect(confirmation).toHaveTextContent('Маршрут')
    expect(commands.some(({method}) => method === apiMethods.falconModelRouteWriteRequest)).toBe(
        false,
    )
    await user.click(within(confirmation).getByRole('button', {name: 'Записать маршрут'}))
    expect(await screen.findByText(falconRoute.routeName)).toBeVisible()
    expect(screen.queryByRole('group', {name: 'Маршруты на Falcon'})).not.toBeInTheDocument()
    expect(commands).toContainEqual(
        expect.objectContaining({
            method: apiMethods.falconModelRouteWriteRequest,
            data: {
                ...falconTarget,
                measureRouteId: 8,
                settings: {routeName: 'Маршрут'},
            },
        }),
    )
    expect(commands).toContainEqual(
        expect.objectContaining({
            method: apiMethods.getMeasureRoutes,
            data: {uid: 12, targetDeviceTypeCode: 16, routeContractVersion: 5},
        }),
    )
    await user.click(screen.getByRole('tab', {name: 'Приём'}))
    const panel = within(screen.getByRole('tabpanel', {name: 'Приём'}))
    expect(
        panel.getByRole('checkbox', {
            name: `${falconRoute.routeName} · ${falconRoute.routeLocation}`,
        }),
    ).toBeChecked()
    expect(panel.getByRole('checkbox', {name: 'Интерактивность'})).toBeChecked()
    expect(panel.getByRole('checkbox', {name: 'Автораспаковка'})).toBeChecked()
    expect(panel.getByRole('checkbox', {name: 'Сохранить в файле'})).toBeChecked()
    expect(panel.getByRole('checkbox', {name: 'Пошаговая распаковка'})).toBeDisabled()
    expect(panel.queryByRole('checkbox', {name: 'Приём с параметрами'})).not.toBeInTheDocument()
    const preview = await previewFalcon(user)
    expect(within(preview).getByText('Всего измерений').nextElementSibling).toHaveTextContent('3')
    const owners = within(preview).getByRole('table', {name: 'Привязка к агрегатам'})
    expect(within(owners).getAllByText('NASOS')).toHaveLength(2)
    expect(within(owners).getByText('12')).toBeVisible()
    expect(within(owners).getByText('Агрегат найден')).toBeVisible()
    const functions = within(preview).getByRole('table', {
        name: 'Сопоставление с функциями маршрута',
    })
    expect(within(functions).getByText('1981763362')).toBeVisible()
    expect(
        within(preview).getByText('Сопоставлено с функциями маршрута').nextElementSibling,
    ).toHaveTextContent('3')
    expect(falconCommands('save')).toHaveLength(0)
    await user.click(within(preview).getByRole('button', {name: 'Сохранить'}))
    expect(await screen.findByText('Измерения Falcon сохранены в базу')).toBeVisible()
    expect(falconCommands('save')).toEqual([{operation: 'save', receptionId: falconReceptionId}])
    expect(falconCommands('receive')).toHaveLength(1)
})

test('Falcon принимает смешанный маршрут с КД и сохраняет его по предпросмотру без привязки к функциям', async () => {
    falconHasContours = true
    const user = userEvent.setup()
    open('/data-import?mode=routes&device=type:16&node=unit%3A12&route=8')
    await addRoute()
    await connectFalcon(user)
    await user.click(screen.getByRole('tab', {name: 'Приём'}))
    await chooseFalconRoute(user)
    const preview = await previewFalcon(user)
    const source = {...falconTarget, routeLocation: falconRoute.routeLocation}
    expect(falconCommands('receive')).toEqual([
        {operation: 'receive', ...source, measureRouteId: 8},
    ])
    expect(within(preview).getByText('Контурных диаграмм').nextElementSibling).toHaveTextContent(
        '2',
    )
    expect(within(preview).getByText('Измерения будут привязаны только к агрегатам.')).toBeVisible()
    const contour = within(await within(preview).findByRole('row', {name: /NASOS: 03v_КД/}))
    expect(contour.getByText('Контурная диаграмма по опоре')).toBeVisible()
    expect(contour.getByText('КД')).toBeVisible()
    expect(contour.getByText('13')).toBeVisible()
    expect(contour.queryByText(/Гц/)).not.toBeInTheDocument()
    expect(falconCommands('save')).toHaveLength(0)

    await user.click(within(preview).getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(falconCommands('save')).toEqual([
            {operation: 'save', receptionId: falconReceptionId},
        ]),
    )
})

test.each([
    ['NO_MEASUREMENTS', 'В источнике Falcon нет измерений'],
    ['AGGREGATE_BINDING_REQUIRED', 'Агрегат не найден'],
] as const)('Falcon запрещает сохранять измерения при %s', async (state, message) => {
    falconMeasurementState = state
    const user = userEvent.setup()
    open('/data-import?mode=routes&device=type:16')
    await connectFalcon(user)
    await user.click(screen.getByRole('tab', {name: 'Приём'}))
    await chooseFalconRoute(user)
    const receive = screen.getByRole('button', {name: /^Приём$/})
    await user.click(receive)
    expect(await screen.findByText(message)).toBeVisible()
    const save = screen.queryByRole('button', {name: /^Сохранить$/})
    expect(save?.hasAttribute('disabled') ?? true).toBe(true)
    expect(!!screen.queryByRole('dialog')).toBe(state !== 'NO_MEASUREMENTS')
    expect(falconCommands('receive')).toEqual([
        {operation: 'receive', ...falconTarget, routeLocation: falconRoute.routeLocation},
    ])
    expect(falconCommands('save')).toHaveLength(0)
})

test('Falcon принимает несколько выбранных маршрутов по очереди', async () => {
    const user = userEvent.setup()
    open('/data-import?mode=routes&device=type:16&node=unit%3A12&route=8')
    await addRoute()
    await connectFalcon(user)
    await user.click(screen.getByRole('tab', {name: 'Приём'}))
    for (const {routeName, routeLocation} of [falconRoute, otherFalconRoute]) {
        await user.click(
            await screen.findByRole('checkbox', {name: `${routeName} · ${routeLocation}`}),
        )
    }
    const first = await previewFalcon(user)
    expect(first).toHaveAccessibleDescription(otherFalconRoute.routeName)
    expect(falconCommands('receive')).toEqual([
        {operation: 'receive', ...falconTarget, routeLocation: otherFalconRoute.routeLocation},
    ])
    await user.click(within(first).getByRole('button', {name: 'Сохранить'}))
    const second = await screen.findByRole('dialog', {
        name: 'Полученные данные Falcon',
        description: falconRoute.routeName,
    })
    expect(falconCommands('save')).toEqual([
        {operation: 'save', receptionId: otherFalconReceptionId},
    ])
    expect(falconCommands('receive')).toEqual([
        {operation: 'receive', ...falconTarget, routeLocation: otherFalconRoute.routeLocation},
        {operation: 'receive', ...falconTarget, routeLocation: falconRoute.routeLocation},
    ])
    await user.click(within(second).getByText('Закрыть', {selector: 'button'}))
    await waitFor(() =>
        expect(falconCommands('release')).toEqual([
            {operation: 'release', receptionId: otherFalconReceptionId},
            {operation: 'release', receptionId: falconReceptionId},
        ]),
    )
    expect(falconCommands('save')).toHaveLength(1)
})

test('Falcon записывает выбранные агрегаты и только потом экспортирует их из того же набора', async () => {
    falconHasSecondOwner = true
    const user = userEvent.setup()
    open('/data-import?mode=receive&device=type:16')
    await connectFalcon(user)
    await chooseFalconRoute(user)
    const preview = await previewFalcon(user, true)
    await user.click(within(preview).getByRole('checkbox', {name: 'NASOS'}))
    expect(falconCommands('save')).toHaveLength(0)
    await user.click(within(preview).getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(falconCommands('export')).toEqual([
            {operation: 'export', receptionId: falconReceptionId, selectedAggregates: ['MOTOR']},
        ]),
    )
    expect(falconCommands('receive')).toHaveLength(1)
    expect(falconCommands('save')).toEqual([
        {operation: 'save', receptionId: falconReceptionId, selectedAggregates: ['MOTOR']},
    ])
    const operations = commands.filter(({method}) => method === falconReceptionMethod)
    expect(
        operations
            .map(({data}) => (data as {operation: string}).operation)
            .filter((operation) => operation !== 'records'),
    ).toEqual(['receive', 'save', 'export'])
    expect(await screen.findByText('Не удалось скачать резервную копию Falcon')).toBeVisible()
})

test.each([true, false])(
    'Falcon с выключенной интерактивностью и автораспаковкой %s',
    async (auto) => {
        const user = userEvent.setup()
        open('/data-import?mode=receive&device=type:16')
        await connectFalcon(user)
        await chooseFalconRoute(user)
        await user.click(screen.getByRole('checkbox', {name: 'Интерактивность'}))
        if (!auto) await user.click(screen.getByRole('checkbox', {name: 'Автораспаковка'}))
        await user.click(screen.getByRole('button', {name: /^Приём$/}))
        if (!auto) {
            const preview = await screen.findByRole('dialog', {name: 'Полученные данные Falcon'})
            await user.click(within(preview).getByText('Закрыть', {selector: 'button'}))
        }
        await waitFor(() =>
            expect(falconCommands('export')).toEqual([
                {operation: 'export', receptionId: falconReceptionId},
            ]),
        )
        expect(falconCommands('receive')).toHaveLength(1)
        expect(falconCommands('save')).toHaveLength(auto ? 1 : 0)
    },
)

test('Falcon скачивает проверенный OPD и освобождает набор после закрытия передачи', async () => {
    falconExportSuccess = true
    let finishExport = () => {}
    falconExportReleaseReady = new Promise((resolve) => {
        finishExport = resolve
    })
    const createObjectURL = vi.fn<typeof URL.createObjectURL>(() => 'blob:falcon')
    const clicks: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
    ) {
        clicks.push(this.download)
    })
    vi.stubGlobal(
        'URL',
        class extends URL {
            static createObjectURL = createObjectURL
            static revokeObjectURL = vi.fn<typeof URL.revokeObjectURL>()
        },
    )
    try {
        const user = userEvent.setup()
        open('/data-import?mode=receive&device=type:16')
        await connectFalcon(user)
        await chooseFalconRoute(user)
        const dialog = await previewFalcon(user, true)
        await user.click(within(dialog).getByRole('button', {name: /^Сохранить$/}))
        await waitFor(() => expect(falconCommands('exportRelease')).toHaveLength(1))
        expect(falconCommands('release')).toHaveLength(0)
        expect(createObjectURL).not.toHaveBeenCalled()
        act(finishExport)
        await waitFor(() => expect(falconCommands('release')).toHaveLength(1))
        expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({size: 3}))
        expect(clicks).toEqual(['falcon_2026_1208_1530.opd'])
    } finally {
        finishExport()
        vi.unstubAllGlobals()
    }
})

test('Falcon загружает OPD при выборе файла и открывает просмотр без повторного чтения', async () => {
    const user = userEvent.setup()
    open('/data-import?mode=receive&device=type:16')
    await screen.findByRole('button', {name: 'Проверить подключение'})
    await user.click(screen.getByRole('combobox', {name: 'Данные'}))
    await user.click(await screen.findByRole('option', {name: 'Файл'}))
    expect(screen.queryByRole('checkbox', {name: 'Сохранить в файле'})).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', {name: 'Автораспаковка'})).not.toBeInTheDocument()
    const file = new File(['abc'], 'backup.opd')
    Object.defineProperty(file, 'slice', {value: () => new NodeBlob(['abc'])})
    const input = screen.getByLabelText('Файл Falcon')
    const openFile = vi.spyOn(input, 'click')
    await user.click(screen.getByRole('button', {name: 'Открыть файл Falcon'}))
    expect(openFile).toHaveBeenCalledOnce()
    expect(input).not.toBeVisible()
    await user.upload(input, file)
    expect(screen.getByText('backup.opd')).toBeVisible()
    await user.click(await screen.findByRole('button', {name: 'Просмотр'}))
    const preview = await screen.findByRole('dialog', {name: 'Полученные данные Falcon'})
    const records = await within(preview).findByRole('table', {name: 'Принятые измерения'})
    const scalarRecord = within(within(records).getByRole('row', {name: /00NASOS/}))
    expect(scalarRecord.getByText('12,50')).toBeVisible()
    expect(scalarRecord.getByText('Цельсия (С)')).toBeVisible()
    expect(scalarRecord.getByText('0 · Второе горизонтальное')).toBeVisible()
    expect(scalarRecord.getByText('08.12.2026 15:30:00')).toBeVisible()
    expect(falconCommands('records')).toEqual([
        {operation: 'records', receptionId: falconReceptionId, offset: 0},
    ])
    expect(falconCommands('save')).toHaveLength(0)
    await user.click(within(preview).getByRole('button', {name: 'Сохранить'}))
    await waitFor(() =>
        expect(falconCommands('save')).toEqual([
            {operation: 'save', receptionId: falconReceptionId},
        ]),
    )
    expect(falconCommands('receive')).toEqual([
        {operation: 'receive', uploadToken: falconUploadToken},
    ])
    expect(falconCommands('export')).toHaveLength(0)
})

test('Falcon фильтрует принятые записи по выбранным агрегатам до разбивки на страницы', async () => {
    falconHasSecondOwner = true
    falconHasManyRecords = true
    const user = userEvent.setup()
    open('/data-import?mode=receive&device=type:16')
    await connectFalcon(user)
    await chooseFalconRoute(user)
    const preview = within(await previewFalcon(user))
    const measurementTable = async () =>
        within(await preview.findByRole('table', {name: 'Принятые измерения'}))
    expect(preview.getByRole('tab', {name: 'Все'})).toHaveAttribute('aria-selected', 'true')
    expect((await measurementTable()).queryByText('MOTOR', {exact: true})).not.toBeInTheDocument()
    await user.click(preview.getByRole('button', {name: 'Следующие измерения'}))
    expect(await (await measurementTable()).findByText('MOTOR', {exact: true})).toBeVisible()

    await user.click(preview.getByRole('checkbox', {name: 'NASOS'}))
    expect((await measurementTable()).getByText('MOTOR', {exact: true})).toBeVisible()
    expect((await measurementTable()).getByText('NASOS', {exact: true})).toBeVisible()

    await user.click(preview.getByRole('tab', {name: 'По агрегатам'}))
    expect(await (await measurementTable()).findByText('MOTOR', {exact: true})).toBeVisible()
    expect((await measurementTable()).queryByText('NASOS', {exact: true})).not.toBeInTheDocument()
    expect(preview.queryByRole('button', {name: 'Следующие измерения'})).not.toBeInTheDocument()
    expect(falconCommands('records')).toContainEqual({
        operation: 'records',
        receptionId: falconReceptionId,
        offset: 0,
        selectedAggregates: ['MOTOR'],
    })

    await user.click(preview.getByRole('checkbox', {name: 'MOTOR'}))
    expect(preview.getByText('Выберите агрегаты для просмотра')).toBeVisible()
    expect(preview.queryByRole('table', {name: 'Принятые измерения'})).not.toBeInTheDocument()
    await user.click(preview.getByRole('checkbox', {name: 'MOTOR'}))
    expect(await (await measurementTable()).findByText('MOTOR', {exact: true})).toBeVisible()

    await user.click(preview.getByRole('tab', {name: 'Все'}))
    expect(await (await measurementTable()).findAllByText('NASOS', {exact: true})).toHaveLength(50)
    await user.click(preview.getByRole('button', {name: /^Сохранить$/}))
    await waitFor(() =>
        expect(falconCommands('save')).toEqual([
            {operation: 'save', receptionId: falconReceptionId, selectedAggregates: ['MOTOR']},
        ]),
    )
    expect(falconCommands('receive')).toHaveLength(1)
})

test('Falcon закрывает просмотр после истечения срока хранения принятого набора', async () => {
    falconSaveExpired = true
    const user = userEvent.setup()
    open('/data-import?mode=receive&device=type:16')
    await connectFalcon(user)
    await chooseFalconRoute(user)
    const preview = within(await previewFalcon(user))
    await user.click(preview.getByRole('button', {name: /^Сохранить$/}))
    expect(
        await screen.findByText(
            'Срок хранения принятого набора Falcon истёк. Выполните приём заново.',
        ),
    ).toBeVisible()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(falconCommands('receive')).toHaveLength(1)
    expect(falconCommands('release')).toHaveLength(1)
    expect(falconCommands('export')).toHaveLength(0)
})

test('Falcon разрешает записать подтверждённый агрегат после исключения неподтверждённого', async () => {
    falconHasSecondOwner = true
    falconMeasurementState = 'AGGREGATE_BINDING_REQUIRED'
    const user = userEvent.setup()
    open('/data-import?mode=receive&device=type:16')
    await connectFalcon(user)
    await chooseFalconRoute(user)
    const preview = await previewFalcon(user)
    const save = within(preview).getByRole('button', {name: /^Сохранить$/})
    expect(save).toBeDisabled()
    await user.click(within(preview).getByRole('checkbox', {name: 'NASOS'}))
    expect(save).toBeEnabled()
    await user.click(save)
    await waitFor(() =>
        expect(falconCommands('save')).toEqual([
            {operation: 'save', receptionId: falconReceptionId, selectedAggregates: ['MOTOR']},
        ]),
    )
    expect(falconCommands('receive')).toHaveLength(1)
})

test('Falcon распаковывает выбранный ZDL после запуска приёма по настройкам менеджера', async () => {
    const user = userEvent.setup()
    open('/data-import?mode=receive&device=type:16')
    await screen.findByRole('button', {name: 'Проверить подключение'})
    const interactive = screen.getByRole('checkbox', {name: 'Интерактивность'})
    await waitFor(() => expect(interactive).toBeEnabled())
    await user.click(interactive)
    expect(interactive).not.toBeChecked()
    await user.click(screen.getByRole('combobox', {name: 'Данные'}))
    await user.click(await screen.findByRole('option', {name: 'Файл'}))
    const input = screen.getByLabelText('Файл Falcon')
    const opd = new File(['abc'], 'backup.opd')
    Object.defineProperty(opd, 'slice', {value: () => new NodeBlob(['abc'])})
    await user.upload(input, opd)
    expect(await screen.findByRole('button', {name: 'Просмотр'})).toBeEnabled()
    const file = new File(['abc'], 'backup.zdl')
    Object.defineProperty(file, 'slice', {value: () => new NodeBlob(['abc'])})
    await user.upload(input, file)
    expect(falconCommands('receive')).toHaveLength(1)
    expect(screen.getByRole('button', {name: 'Просмотр'})).toBeDisabled()
    await user.click(screen.getByRole('button', {name: /^Приём$/}))
    await waitFor(() =>
        expect(falconCommands('export')).toEqual([
            {operation: 'export', receptionId: falconReceptionId},
        ]),
    )
    expect(falconCommands('save')).toEqual([{operation: 'save', receptionId: falconReceptionId}])
    expect(falconCommands('receive')).toHaveLength(2)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('Falcon сохраняет блокировку при изменении состава во время записи', async () => {
    let finish!: () => void
    falconWriteWait = new Promise<void>((resolve) => {
        finish = resolve
    })
    const user = userEvent.setup()
    open('/data-import?mode=routes&device=type:16&node=unit%3A12&route=8')
    await addRoute()
    await connectFalcon(user)
    await user.click(screen.getByRole('button', {name: 'Маршрут в анализатор'}))
    const confirmation = await screen.findByRole('dialog', {name: 'Записать маршрут в Falcon?'})
    await user.click(within(confirmation).getByRole('button', {name: 'Записать маршрут'}))
    await user.click(screen.getByRole('button', {name: /Удалить из маршрута/}))
    await act(async () => finish())
    expect(await screen.findByText('Прочитайте каталог перед повторной записью')).toBeVisible()
    await addRoute()
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
})

test('Falcon блокирует повторную передачу до чтения каталога после неизвестного результата', async () => {
    falconWriteFailed = true
    const user = userEvent.setup()
    open('/data-import?mode=routes&device=type:16&node=unit%3A12&route=8')
    await addRoute()
    await connectFalcon(user)
    const send = screen.getByRole('button', {name: 'Маршрут в анализатор'})
    await waitFor(() => expect(send).toBeEnabled())
    await user.click(send)
    const confirmation = await screen.findByRole('dialog', {name: 'Записать маршрут в Falcon?'})
    await user.click(within(confirmation).getByRole('button', {name: 'Записать маршрут'}))
    expect(await screen.findByText('Прочитайте каталог перед повторной записью')).toBeVisible()
    expect(send).toBeDisabled()
    const read = screen.getByRole('button', {name: 'Прочитать каталог'})
    await waitFor(() => expect(read).toBeEnabled())
    await user.click(read)
    await waitFor(() => expect(send).toBeEnabled())
    expect(
        commands.filter(({method}) => method === apiMethods.falconModelRouteWriteRequest),
    ).toHaveLength(1)
})

function open(path = '/data-import?mode=receive&node=unit%3A12&device=4&route=8', userId = 1) {
    useSessionStore
        .getState()
        .setSession({user: {id: userId, login: 'test', name: 'Оператор'}, token: 'test'})
    const router = createMemoryRouter(routes, {initialEntries: [path]})
    routers.push(router)
    render(<RouterProvider router={router} />, {wrapper: AppProviders})
    return router
}

test.each(['receive', 'routes'])(
    'автоматически проверяет СТД-500 при входе на вкладку %s',
    async (mode) => {
        open(`/data-import?mode=${mode}&device=type%3A21`)
        expect(await screen.findByText('СТД-500 подключён')).toBeVisible()
        expect(
            commands.filter(({method}) => method === apiMethods.portableDeviceDiscoveryRequest),
        ).toEqual([expect.objectContaining({data: {deviceType: 'STD500'}})])
        expect(
            commands.some(({method}) => method === apiMethods.getMeasureRouteDeviceBindings),
        ).toBe(false)
    },
)

test('начинает поиск после выбора СТД-500 и скрывает статус после смены модели', async () => {
    open('/data-import?mode=receive&device=type%3A16')
    const analyzer = await screen.findByRole('combobox', {name: 'Анализатор'})
    await waitFor(() => expect(analyzer).toHaveTextContent('Falcon'))
    expect(commands.some(({method}) => method === apiMethods.portableDeviceDiscoveryRequest)).toBe(
        false,
    )

    await userEvent.click(analyzer)
    await userEvent.click(await screen.findByRole('option', {name: 'STD-500'}))
    expect(await screen.findByText('СТД-500 подключён')).toBeVisible()

    await userEvent.click(analyzer)
    await userEvent.click(await screen.findByRole('option', {name: 'Falcon'}))
    expect(screen.queryByText('СТД-500 подключён')).not.toBeInTheDocument()
})

test('выполняет команду приёма после завершения уже начатого фонового поиска СТД-500', async () => {
    let finishDiscovery!: () => void
    std500DiscoveryReady = new Promise<void>((resolve) => {
        finishDiscovery = resolve
    })
    open('/data-import?mode=receive&device=type%3A21')
    try {
        expect(await screen.findByText('Проверяем подключение СТД-500…')).toBeVisible()
        const receive = screen.getByRole('button', {name: /^Приём$/})
        await waitFor(() => expect(receive).toBeEnabled())
        await userEvent.click(receive)
        expect(receive).toBeDisabled()
        expect(
            commands.filter(({method}) => method === apiMethods.portableDeviceDiscoveryRequest),
        ).toHaveLength(1)
    } finally {
        finishDiscovery()
    }
    const view = screen.getByRole('button', {name: 'Просмотр'})
    await waitFor(() => expect(view).toBeEnabled())
    await userEvent.click(view)
    expect(await screen.findByRole('dialog', {name: 'Полученные данные СТД-500'})).toBeVisible()
})

test.each([
    ['СТД-500', 21],
    ['СТД-510', 22],
    ['СТД-3300', 18],
] as const)('показывает общие элементы карточки приёма для %s', async (name, code) => {
    open(`/data-import?mode=receive&device=type%3A${code}`)
    const reception = within(await screen.findByRole('region', {name: `Приём с ${name}`}))
    const actions = reception.getAllByRole('button')
    expect(actions.slice(-3)).toEqual([
        reception.getByRole('button', {name: /^Приём$/}),
        reception.getByRole('button', {name: 'Просмотр'}),
        reception.getByRole('button', {name: 'Распаковка'}),
    ])
    const saveFile = reception.getByRole('checkbox', {name: 'Сохранить в файле'})
    const folder = reception.getByRole('button', {name: `Выбрать папку для файла ${name}`})
    expect(saveFile.closest('label')?.parentElement).toContainElement(folder)
    await userEvent.click(reception.getByRole('combobox', {name: 'Данные'}))
    expect(await screen.findByRole('option', {name: 'Файл'})).toHaveAttribute(
        'aria-disabled',
        'true',
    )
})

test('повторно открывает просмотр СТД-500 без чтения прибора', async () => {
    open('/data-import?mode=receive&device=type%3A21')
    const reception = within(await screen.findByRole('region', {name: 'Приём с СТД-500'}))
    const user = userEvent.setup()
    await user.click(reception.getByRole('button', {name: /^Приём$/}))
    const view = reception.getByRole('button', {name: 'Просмотр'})
    await waitFor(() => expect(view).toBeEnabled())
    await user.click(view)
    const dialog = await screen.findByRole('dialog', {name: 'Полученные данные СТД-500'})
    await user.keyboard('{Escape}')
    await waitFor(() => expect(dialog).not.toBeInTheDocument())
    const commandCount = commands.length
    view.focus()
    await user.keyboard('{Enter}')
    const reopened = await screen.findByRole('dialog', {name: 'Полученные данные СТД-500'})
    expect(reopened).toBeVisible()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(view).toHaveFocus())
    expect(commands).toHaveLength(commandCount)
})

async function clickStd3300Receive() {
    const panel = within(await screen.findByRole('region', {name: 'Приём с СТД-3300'}))
    const receive = panel.getByRole('button', {name: 'Приём'})
    await waitFor(() => expect(receive).toBeEnabled())
    await userEvent.click(receive)
}

async function openStd3300Inventory() {
    await clickStd3300Receive()
    const dialog = within(await screen.findByRole('dialog', {name: 'Маршруты'}))
    return {dialog, confirm: dialog.getByRole('button', {name: 'Принять'})}
}

test('СТД-3300 принимает выбранные задания прибора без агрегата в дереве', async () => {
    open('/data-import?mode=receive&device=type%3A18')
    const {dialog, confirm} = await openStd3300Inventory()
    expect(screen.queryByRole('combobox', {name: 'Маршрут агрегата'})).not.toBeInTheDocument()
    expect(commands.map(({method}) => method)).not.toContain(apiMethods.getMeasureRoutes)
    expect(confirm).toBeDisabled()
    await userEvent.click(await dialog.findByRole('checkbox', {name: /Контрольный/}))
    await userEvent.click(dialog.getByRole('checkbox', {name: /Обход прибора/}))
    expect(commands.some(({method}) => method === apiMethods.std3300DeviceReceptionRequest)).toBe(
        false,
    )
    await userEvent.click(confirm)
    const notice = await screen.findByText('Измерения СТД-3300 сохранены')
    expect(notice.closest('[data-sonner-toast]')).not.toBeNull()
    expect(screen.queryByRole('region', {name: 'Результат приёма'})).not.toBeInTheDocument()
    expect(screen.queryByText(/Получено точек/)).not.toBeInTheDocument()
    expect(
        commands.filter(({method}) => method === apiMethods.std3300DeviceReceptionRequest),
    ).toEqual([
        {
            iface: apiIfaces.hub,
            method: apiMethods.std3300DeviceReceptionRequest,
            data: {
                deviceKey: 'std:3300',
                routeGuards: [
                    {sourceRouteNumber: 2, routeInfoSemanticSha256: captureSha},
                    {sourceRouteNumber: 3, routeInfoSemanticSha256: targetSha},
                ],
                persist: true,
                loadParameters: true,
            },
        },
    ])
})

test('выбор агрегата не меняет открытый список СТД-3300, отмена не запускает приём', async () => {
    const router = open('/data-import?mode=receive&device=type%3A18&node=unit%3A12')
    const {dialog} = await openStd3300Inventory()
    const route = await dialog.findByRole('checkbox', {name: /Обход прибора/})
    await userEvent.click(route)
    await act(() => router.navigate('/data-import?mode=receive&device=type%3A18&node=unit%3A13'))
    expect(route).toBeChecked()
    await userEvent.click(dialog.getByRole('button', {name: 'Отмена'}))
    expect(screen.queryByRole('dialog', {name: 'Маршруты'})).not.toBeInTheDocument()
    expect(commands.map(({method}) => method)).not.toContain(
        apiMethods.std3300DeviceReceptionRequest,
    )
})

test.each([
    ['saved', 'Измерения СТД-3300 сохранены'],
    ['readback-failed', 'Приём завершён частично'],
] as const)(
    'СТД-3300 обновляет архив обоих агрегатов и сообщает о приёме в тосте при исходе %s',
    async (outcome, title) => {
        std3300Composed = true
        std3300Outcome = outcome
        open('/data-import?mode=receive&device=type%3A18&node=unit%3A12&route=8')
        const cached = [12, 13].flatMap((uid) => [
            queryKeys.home.acousticPeriods(uid, '2026-12-01', '2026-12-02'),
            queryKeys.home.acousticRecords(uid, '2026-12-01', false, null),
        ])
        for (const key of cached) queryClient.setQueryData(key, [])
        const {dialog, confirm} = await openStd3300Inventory()
        await userEvent.click(await dialog.findByRole('checkbox', {name: /Обход прибора/}))
        await userEvent.click(confirm)
        expect((await screen.findByText(title)).closest('[data-sonner-toast]')).not.toBeNull()
        expect(screen.queryByRole('table', {name: 'Принятые точки'})).not.toBeInTheDocument()
        for (const key of cached) expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true)
    },
)

test('СТД-3300 показывает ожидание приёма в тосте и обновляет его после сохранения', async () => {
    let releaseResponse = () => {}
    std3300ResponseReady = new Promise<void>((resolve) => {
        releaseResponse = resolve
    })
    try {
        open('/data-import?mode=receive&device=type%3A18')
        const {dialog, confirm} = await openStd3300Inventory()
        await userEvent.click(await dialog.findByRole('checkbox', {name: /Обход прибора/}))
        await userEvent.click(confirm)
        const loading = await screen.findByText('Идёт приём и сохранение СТД-3300…')
        const toast = loading.closest<HTMLElement>('[data-sonner-toast]')!
        expect(toast).toBeInTheDocument()
        expect(screen.queryByRole('region', {name: 'Результат приёма'})).not.toBeInTheDocument()
        await act(async () => releaseResponse())
        expect(await within(toast).findByText('Измерения СТД-3300 сохранены')).toBeVisible()
    } finally {
        releaseResponse()
    }
})

test('на вкладке приёма СТД-3300 можно читать без автораспаковки и параметров', async () => {
    open('/data-import?mode=receive&device=type%3A18')
    const parameters = await screen.findByRole('checkbox', {name: 'Приём с параметрами'})
    const autoUnpack = screen.getByRole('checkbox', {name: 'Автораспаковка'})
    await userEvent.click(autoUnpack)
    expect(autoUnpack).not.toBeChecked()
    await userEvent.click(parameters)
    expect(parameters).not.toBeChecked()
    const {dialog, confirm} = await openStd3300Inventory()
    expect(dialog.queryByRole('checkbox', {name: 'Удалить после выгрузки'})).not.toBeInTheDocument()
    await userEvent.click(await dialog.findByRole('checkbox', {name: /Обход прибора/}))
    await userEvent.click(confirm)
    expect(
        (await screen.findByText('Измерения СТД-3300 получены')).closest('[data-sonner-toast]'),
    ).not.toBeNull()
    expect(screen.queryByText(/Получено точек/)).not.toBeInTheDocument()
    expect(
        commands.find(({method}) => method === apiMethods.std3300DeviceReceptionRequest)?.data,
    ).toMatchObject({
        persist: false,
        loadParameters: false,
    })
})

test('СТД-3300 показывает записи принятого набора в отдельном окне без автораспаковки', async () => {
    std3300PreviewSupported = true
    open('/data-import?mode=receive&device=type%3A18')
    const preview = await screen.findByRole('button', {name: 'Просмотр'})
    expect(preview).toBeDisabled()
    await userEvent.click(screen.getByRole('checkbox', {name: 'Автораспаковка'}))
    const {dialog, confirm} = await openStd3300Inventory()
    await userEvent.click(await dialog.findByRole('checkbox', {name: /Контрольный/}))
    await userEvent.click(dialog.getByRole('checkbox', {name: /Обход прибора/}))
    await userEvent.click(confirm)
    await screen.findByText('Измерения СТД-3300 получены')
    act(() => {
        queryClient.setQueryData(queryKeys.dataImport.std3300Connection, {
            isSuccess: false,
            deviceKey: '',
            connectionStatus: 'DISCONNECTED',
        })
    })
    await waitFor(() => expect(screen.getByRole('button', {name: /^Приём$/})).toBeDisabled())
    const enabledPreview = await screen.findByRole('button', {name: 'Просмотр'})
    expect(enabledPreview).toBeEnabled()
    expect(screen.queryByText(/Всего записей/)).not.toBeInTheDocument()
    expect(
        commands.filter(({method}) => method === apiMethods.std3300ReceptionPreviewPageRequest),
    ).toHaveLength(0)
    await userEvent.click(enabledPreview)
    const details = within(
        await screen.findByRole('dialog', {name: 'Просмотр упакованных записей'}),
    )
    await details.findByRole('button', {name: '01гНАСОС'})
    expect(details.getByText('Горизонтальное')).toBeVisible()
    expect(details.getByText('Ускорение(м/с2)')).toBeVisible()
    await userEvent.click(details.getByRole('button', {name: '01гМОТОР'}))
    expect(details.getByText('СКЗ по волне')).toBeVisible()
    await userEvent.click(details.getByRole('tab', {name: 'По агрегатам'}))
    expect(details.queryByRole('button', {name: '01гНАСОС'})).not.toBeInTheDocument()
    expect(details.getByRole('button', {name: '01гМОТОР'})).toBeVisible()
    await userEvent.click(details.getByRole('button', {name: 'Закрыть'}))
    expect(
        commands.filter(({method}) => method === apiMethods.std3300ReceptionPreviewPageRequest),
    ).toEqual(
        [std3300PreviewToken, std3300ComposedPreviewToken].map((token) => ({
            iface: apiIfaces.hub,
            method: apiMethods.std3300ReceptionPreviewPageRequest,
            data: {deviceKey: 'std:3300', hubUid: 'hub-3300', token, offset: 0},
        })),
    )
    const receptions = commands.filter(
        ({method}) => method === apiMethods.std3300DeviceReceptionRequest,
    )
    expect(receptions).toHaveLength(1)
    expect(receptions[0]?.data).toMatchObject({persist: false})
})

test('ошибка просмотра СТД-3300 видна только в тосте', async () => {
    std3300PreviewSupported = true
    std3300UnavailablePreview = 'all'
    open('/data-import?mode=receive&device=type%3A18')
    const {dialog, confirm} = await openStd3300Inventory()
    await userEvent.click(await dialog.findByRole('checkbox', {name: /Контрольный/}))
    await userEvent.click(confirm)
    await screen.findByText('Измерения СТД-3300 сохранены')
    await userEvent.click(screen.getByRole('button', {name: 'Просмотр'}))
    const error = await screen.findByText('Не удалось открыть принятые записи СТД-3300')
    expect(error.closest('[data-sonner-toast]')).not.toBeNull()
    expect(
        screen.queryByRole('dialog', {name: 'Просмотр упакованных записей'}),
    ).not.toBeInTheDocument()
})

test('СТД-3300 показывает доступное задание при истечении срока другого снимка', async () => {
    std3300PreviewSupported = true
    std3300UnavailablePreview = 'first'
    open('/data-import?mode=receive&device=type%3A18')
    const {dialog, confirm} = await openStd3300Inventory()
    await userEvent.click(await dialog.findByRole('checkbox', {name: /Контрольный/}))
    await userEvent.click(dialog.getByRole('checkbox', {name: /Обход прибора/}))
    await userEvent.click(confirm)
    await screen.findByText('Измерения СТД-3300 сохранены')
    await userEvent.click(screen.getByRole('button', {name: 'Просмотр'}))
    const preview = within(
        await screen.findByRole('dialog', {name: 'Просмотр упакованных записей'}),
    )
    expect(await preview.findByRole('button', {name: '01гМОТОР'})).toBeVisible()
    expect(preview.queryByRole('button', {name: '01гНАСОС'})).not.toBeInTheDocument()
    const warning = await screen.findByText('Часть записей СТД-3300 недоступна для просмотра')
    expect(warning.closest('[data-sonner-toast]')).not.toBeNull()
})

test('СТД-3300 отдельно сообщает об отсутствии снимка у принятого задания', async () => {
    std3300PreviewSupported = true
    std3300UnavailablePreview = 'missing'
    open('/data-import?mode=receive&device=type%3A18')
    const {dialog, confirm} = await openStd3300Inventory()
    await userEvent.click(await dialog.findByRole('checkbox', {name: /Контрольный/}))
    await userEvent.click(confirm)
    await screen.findByText('Измерения СТД-3300 сохранены')
    const warning = await screen.findByText('Принятые записи СТД-3300 недоступны для просмотра')
    expect(warning.closest('[data-sonner-toast]')).not.toBeNull()
    expect(screen.getByRole('button', {name: 'Просмотр'})).toBeDisabled()
})

test('СТД-3300 сохраняет .std и распаковывает выбранную запись уже принятого пакета', async () => {
    std3300PacketSupported = true
    std3300UnknownApplyRecord = 1
    const download = vi.fn<(blob: Blob) => string>(() => 'blob:std3300')
    const clickLink = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const BrowserURL = URL
    vi.stubGlobal('Blob', NodeBlob)
    vi.stubGlobal(
        'URL',
        class extends BrowserURL {
            static createObjectURL = download
            static revokeObjectURL = vi.fn<typeof URL.revokeObjectURL>()
        },
    )
    try {
        open('/data-import?mode=receive&device=type%3A18')
        await screen.findByRole('checkbox', {name: 'Приём с параметрами'})
        const save = await screen.findByRole('checkbox', {name: 'Сохранить в файле'})
        await waitFor(() => expect(save).toBeEnabled())
        await userEvent.click(save)
        expect(save).toBeChecked()
        await userEvent.click(screen.getByRole('checkbox', {name: 'Автораспаковка'}))
        await userEvent.click(screen.getByRole('checkbox', {name: 'Пошаговая распаковка'}))
        const {dialog, confirm} = await openStd3300Inventory()
        await userEvent.click(await dialog.findByRole('checkbox', {name: /Контрольный/}))
        await userEvent.click(dialog.getByRole('checkbox', {name: /Обход прибора/}))
        await userEvent.click(confirm)
        await screen.findByText('Файл СТД-3300 сохранён')
        expect(download).toHaveBeenCalledTimes(1)
        const blob = download.mock.calls[0]?.[0]
        expect([...new Uint8Array(await blob!.arrayBuffer())]).toEqual([1, 2])
        expect(
            commands.some(({method}) => method === apiMethods.std3300ReceptionUnpackRequest),
        ).toBe(false)
        act(() => {
            queryClient.setQueryData(queryKeys.dataImport.std3300Connection, {
                isSuccess: false,
                deviceKey: '',
                connectionStatus: 'DISCONNECTED',
            })
        })
        await waitFor(() => expect(screen.getByRole('button', {name: /^Приём$/})).toBeDisabled())
        await userEvent.click(screen.getByRole('button', {name: 'Распаковка'}))
        const unpack = within(await screen.findByRole('dialog', {name: 'Распаковка'}))
        await unpack.findByText('Запись 1 из 2')
        expect(unpack.getByText('01гНАСОС')).toBeVisible()
        await userEvent.click(unpack.getByRole('button', {name: 'Пропустить запись'}))
        await unpack.findByText('Запись 2 из 2')
        await userEvent.click(unpack.getByRole('button', {name: 'Распаковать'}))
        await screen.findByText('Подтверждение записи потеряно.')
        await userEvent.click(unpack.getByRole('button', {name: 'Проверить и продолжить'}))
        await screen.findByText('Распаковка СТД-3300 завершена')
        const receptions = commands.filter(
            ({method}) => method === apiMethods.std3300DeviceReceptionRequest,
        )
        expect(receptions).toHaveLength(1)
        expect(receptions[0]?.data).toMatchObject({persist: false, stage: true})
        expect(
            commands
                .filter(
                    ({method, data}) =>
                        method === apiMethods.std3300ReceptionUnpackRequest &&
                        (data as {action?: string}).action === 'apply',
                )
                .map(({data}) => data),
        ).toEqual([{batchId: std3300PacketId, action: 'apply', recordIndex: 1}])
    } finally {
        clickLink.mockRestore()
        vi.unstubAllGlobals()
    }
})

test.each([false, true])(
    'СТД-3300 продолжает автораспаковку при ошибке файла (интерактивность: %s)',
    async (interactive) => {
        std3300PacketSupported = true
        std3300UnassignedRecord = interactive ? 0 : undefined
        let archiveStartedBeforeSave = true
        const save = vi.fn<() => Promise<never>>(async () => {
            archiveStartedBeforeSave = commands.some(
                ({method}) => method === apiMethods.std3300ReceptionUnpackRequest,
            )
            throw new Error('Папка недоступна для записи')
        })
        vi.stubGlobal('Blob', NodeBlob)
        vi.stubGlobal('desktop', {
            pickStd3300ExportFolder: async () => ({id: 'std3300-test', path: '/test/std3300'}),
            saveStd3300ExportFile: save,
        })
        try {
            open('/data-import?mode=receive&device=type%3A18')
            const reception = within(await screen.findByRole('region', {name: 'Приём с СТД-3300'}))
            const saveFile = reception.getByRole('checkbox', {name: 'Сохранить в файле'})
            await waitFor(() => expect(saveFile).toBeEnabled())
            await userEvent.click(saveFile)
            await userEvent.click(
                reception.getByRole('button', {name: 'Выбрать папку для файла СТД-3300'}),
            )
            await reception.findByText('/test/std3300')
            if (interactive)
                await userEvent.click(reception.getByRole('checkbox', {name: 'Интерактивность'}))

            const {dialog, confirm} = await openStd3300Inventory()
            await userEvent.click(await dialog.findByRole('checkbox', {name: /Контрольный/}))
            await userEvent.click(confirm)

            expect(await screen.findByText('Папка недоступна для записи')).toBeInTheDocument()
            const result = interactive ? 'Запись 1 из 1' : 'Измерения СТД-3300 сохранены'
            expect(await screen.findByText(result)).toBeVisible()
            expect(save).toHaveBeenCalledTimes(1)
            expect(archiveStartedBeforeSave).toBe(false)
            expect(
                commands.find(({method}) => method === apiMethods.std3300ReceptionUnpackRequest)
                    ?.data,
            ).toMatchObject({action: interactive ? 'inspect' : 'apply'})
        } finally {
            vi.unstubAllGlobals()
        }
    },
)

test('интерактивная автораспаковка СТД-3300 останавливается на записи без назначения', async () => {
    std3300PacketSupported = true
    std3300ArchiveReplacementSupported = true
    std3300UnassignedRecord = 1
    open('/data-import?mode=receive&device=type%3A18')
    await screen.findByRole('checkbox', {name: 'Приём с параметрами'})
    const interactive = await screen.findByRole('checkbox', {name: 'Интерактивность'})
    await waitFor(() => expect(interactive).toBeEnabled())
    await userEvent.click(interactive)
    expect(interactive).toBeChecked()
    const {dialog, confirm} = await openStd3300Inventory()
    await userEvent.click(await dialog.findByRole('checkbox', {name: /Контрольный/}))
    await userEvent.click(dialog.getByRole('checkbox', {name: /Обход прибора/}))
    await userEvent.click(confirm)
    const unpack = within(await screen.findByRole('dialog', {name: 'Распаковка'}))
    expect(await unpack.findByText('Запись 2 из 2')).toBeVisible()
    expect(unpack.getByRole('button', {name: 'Распаковать'})).toBeDisabled()
    expect(await screen.findByText('Запись СТД-3300 требует внимания')).toBeVisible()
    await userEvent.click(unpack.getByRole('button', {name: 'Пропустить запись'}))
    expect(await screen.findByText('Распаковка СТД-3300 завершена')).toBeVisible()
    expect(
        commands
            .filter(
                ({method, data}) =>
                    method === apiMethods.std3300ReceptionUnpackRequest &&
                    (data as {action?: string}).action === 'applyInteractive',
            )
            .map(({data}) => data),
    ).toEqual([
        {
            batchId: std3300PacketId,
            action: 'applyInteractive',
            recordIndex: 0,
            scope: 'record',
            expectedReplacement: null,
        },
    ])
})

test('СТД-3300 оставляет набор, затем подтверждает замену только совпавшей записи', async () => {
    std3300PacketSupported = true
    std3300ArchiveReplacementSupported = true
    std3300ReplacementOffer = true
    open('/data-import?mode=receive&device=type%3A18')
    const reception = within(await screen.findByRole('region', {name: 'Приём с СТД-3300'}))
    const interactive = reception.getByRole('checkbox', {name: 'Интерактивность'})
    await waitFor(() => expect(interactive).toBeEnabled())
    await userEvent.click(interactive)
    const {dialog, confirm} = await openStd3300Inventory()
    await userEvent.click(await dialog.findByRole('checkbox', {name: /Контрольный/}))
    await userEvent.click(confirm)

    const unpack = within(await screen.findByRole('dialog', {name: 'Распаковка'}))
    await unpack.findByText(/есть измерения агрегата.*Заменить этот набор/)
    const archiveWrites = () =>
        commands
            .filter(
                ({method, data}) =>
                    method === apiMethods.std3300ReceptionUnpackRequest &&
                    (data as {action?: string}).action === 'applyInteractive',
            )
            .map(({data}) => data)
    expect(archiveWrites()).toEqual([])
    await userEvent.click(unpack.getByRole('button', {name: 'Оставить'}))
    await unpack.findByText(/есть такая запись/)
    expect(archiveWrites()).toEqual([])
    await userEvent.click(unpack.getByRole('button', {name: 'Заменить'}))
    expect(await screen.findByText('Распаковка СТД-3300 завершена')).toBeVisible()
    expect(archiveWrites()).toEqual([
        {
            batchId: std3300PacketId,
            action: 'applyInteractive',
            recordIndex: 0,
            scope: 'record',
            expectedReplacement: 'b'.repeat(64),
        },
    ])
})

test('неинтерактивная автораспаковка СТД-3300 запускает автозамену из принятого пакета', async () => {
    std3300PacketSupported = true
    std3300ArchiveReplacementSupported = true
    open('/data-import?mode=receive&device=type%3A18')
    const reception = within(await screen.findByRole('region', {name: 'Приём с СТД-3300'}))
    await waitFor(() =>
        expect(reception.getByRole('checkbox', {name: 'Интерактивность'})).toBeEnabled(),
    )
    const {dialog, confirm} = await openStd3300Inventory()
    await userEvent.click(await dialog.findByRole('checkbox', {name: /Контрольный/}))
    await userEvent.click(confirm)

    await screen.findByText('Измерения СТД-3300 сохранены')
    expect(
        commands.find(({method}) => method === apiMethods.std3300DeviceReceptionRequest)?.data,
    ).toMatchObject({persist: false, stage: true, replaceArchive: true})
    expect(
        commands.find(({method}) => method === apiMethods.std3300ReceptionUnpackRequest)?.data,
    ).toEqual({batchId: std3300PacketId, action: 'apply', replaceArchive: true})
})

test('пошаговый флажок СТД-3300 не меняет неинтерактивную автораспаковку', async () => {
    std3300PacketSupported = true
    open('/data-import?mode=receive&device=type%3A18')
    const reception = within(await screen.findByRole('region', {name: 'Приём с СТД-3300'}))
    const step = reception.getByRole('checkbox', {name: 'Пошаговая распаковка'})
    await waitFor(() => expect(step).toBeEnabled())
    await userEvent.click(step)
    const {dialog, confirm} = await openStd3300Inventory()
    await userEvent.click(await dialog.findByRole('checkbox', {name: /Контрольный/}))
    await userEvent.click(confirm)

    await screen.findByText('Измерения СТД-3300 сохранены')
    const receive = commands.find(({method}) => method === apiMethods.std3300DeviceReceptionRequest)
    expect(receive?.data).toMatchObject({persist: true})
    expect(receive?.data).not.toHaveProperty('stage')
    expect(commands.some(({method}) => method === apiMethods.std3300ReceptionUnpackRequest)).toBe(
        false,
    )
})

test('пошаговая распаковка СТД-3300 показывает уже сохранённую запись без повторной записи', async () => {
    std3300PacketSupported = true
    std3300UnknownApplyRecord = 0
    std3300UnknownApplyAttempted = true
    open('/data-import?mode=receive&device=type%3A18')
    await screen.findByRole('checkbox', {name: 'Приём с параметрами'})
    const step = screen.getByRole('checkbox', {name: 'Пошаговая распаковка'})
    await waitFor(() => expect(step).toBeEnabled())
    await userEvent.click(screen.getByRole('checkbox', {name: 'Автораспаковка'}))
    await userEvent.click(step)
    const {dialog, confirm} = await openStd3300Inventory()
    await userEvent.click(await dialog.findByRole('checkbox', {name: /Контрольный/}))
    await userEvent.click(confirm)
    const unpackAction = screen.getByRole('button', {name: 'Распаковка'})
    await waitFor(() => expect(unpackAction).toBeEnabled())
    await userEvent.click(unpackAction)
    const unpack = within(await screen.findByRole('dialog', {name: 'Распаковка'}))
    expect(await unpack.findByText('Запись уже в архиве')).toBeVisible()
    await userEvent.click(unpack.getByRole('button', {name: 'Далее'}))
    await screen.findByText('Распаковка СТД-3300 завершена')
    expect(
        commands.filter(
            ({method, data}) =>
                method === apiMethods.std3300ReceptionUnpackRequest &&
                (data as {action?: string}).action === 'apply',
        ),
    ).toHaveLength(0)
})

test('СТД-3300 сохраняет пакет после перехода на вкладку маршрутов во время приёма', async () => {
    std3300PacketSupported = true
    let finishReceive!: () => void
    std3300ResponseReady = new Promise<void>((resolve) => {
        finishReceive = resolve
    })
    const router = open('/data-import?mode=receive&device=type%3A18')
    try {
        await screen.findByRole('checkbox', {name: 'Приём с параметрами'})
        const interactive = screen.getByRole('checkbox', {name: 'Интерактивность'})
        await waitFor(() => expect(interactive).toBeEnabled())
        await userEvent.click(screen.getByRole('checkbox', {name: 'Автораспаковка'}))
        const {dialog, confirm} = await openStd3300Inventory()
        await userEvent.click(await dialog.findByRole('checkbox', {name: /Контрольный/}))
        await userEvent.click(confirm)
        await screen.findByText('Идёт приём СТД-3300…')
        await act(() => router.navigate('/data-import?mode=routes&device=type%3A18'))
        await act(async () => finishReceive())
        await act(() => router.navigate('/data-import?mode=receive&device=type%3A18'))
        await waitFor(() => expect(screen.getByRole('button', {name: 'Распаковка'})).toBeEnabled())
        expect(
            commands.filter(({method}) => method === apiMethods.std3300DeviceReceptionRequest),
        ).toHaveLength(1)
    } finally {
        finishReceive()
    }
})

test.each([
    ['existing', 'Измерения СТД-3300 уже есть в базе'],
    ['empty', 'В выбранных заданиях нет измерений'],
    ['readback-failed', 'Приём завершён частично'],
] as const)('СТД-3300 показывает результат приёма %s только в тосте', async (outcome, title) => {
    std3300Outcome = outcome
    open('/data-import?mode=receive&device=type%3A18')
    const {dialog, confirm} = await openStd3300Inventory()
    await userEvent.click(await dialog.findByRole('checkbox', {name: /Обход прибора/}))
    await userEvent.click(confirm)
    expect((await screen.findByText(title)).closest('[data-sonner-toast]')).not.toBeNull()
    expect(screen.queryByRole('region', {name: 'Результат приёма'})).not.toBeInTheDocument()
    expect(screen.queryByText(/Получено точек/)).not.toBeInTheDocument()
})

test('СТД-3300 показывает причину ошибки приёма только в тосте', async () => {
    std3300Outcome = 'error'
    open('/data-import?mode=receive&device=type%3A18')
    const {dialog, confirm} = await openStd3300Inventory()
    await userEvent.click(await dialog.findByRole('checkbox', {name: /Обход прибора/}))
    await userEvent.click(confirm)
    const details = await screen.findByText('№ 2. Прибор не ответил.')
    const notice = details.closest<HTMLElement>('[data-sonner-toast]')!
    expect(notice).toBeInTheDocument()
    expect(within(notice).getByText('Приём СТД-3300 не подтверждён')).toBeVisible()
    expect(screen.queryByRole('region', {name: 'Результат приёма'})).not.toBeInTheDocument()
})

test('ошибка чтения списка СТД-3300 закрывает окно и остаётся в тосте', async () => {
    std3300InventoryError = 'Прибор занят.'
    open('/data-import?mode=receive&device=type%3A18')
    await clickStd3300Receive()
    const details = await screen.findByText('Прибор занят.')
    const notice = details.closest<HTMLElement>('[data-sonner-toast]')!
    expect(notice).toBeInTheDocument()
    expect(within(notice).getByText('Не удалось прочитать список маршрутов')).toBeVisible()
    expect(screen.queryByRole('dialog', {name: 'Маршруты'})).not.toBeInTheDocument()
})

test('показывает все флажки приёма СТД-500 и фактический режим сохранения', async () => {
    open('/data-import?mode=receive&device=type%3A21')
    const reception = within(await screen.findByRole('region', {name: 'Приём с СТД-500'}))
    expect(reception.getAllByRole('checkbox')).toHaveLength(5)
    expect(reception.getByRole('checkbox', {name: 'Выгружать сигналы'})).toBeEnabled()
    const autoUnpack = reception.getByRole('checkbox', {name: 'Автораспаковка'})
    expect(autoUnpack).toBeChecked()
    expect(autoUnpack).toBeDisabled()
    for (const name of ['Сохранить в файле', 'Интерактивность', 'Пошаговая распаковка']) {
        const checkbox = reception.getByRole('checkbox', {name})
        expect(checkbox).not.toBeChecked()
        expect(checkbox).toBeDisabled()
    }
})

test('показывает источник «Прибор» и не даёт выбрать «Файл» для СТД-500', async () => {
    open('/data-import?mode=receive&device=type%3A21')
    const reception = within(await screen.findByRole('region', {name: 'Приём с СТД-500'}))
    const source = reception.getByRole('combobox', {name: 'Данные'})
    expect(source).toHaveTextContent('Прибор')
    expect(reception.queryByText(/СКЗ отображается|Приём сразу сохраняет/)).not.toBeInTheDocument()
    await userEvent.click(source)
    expect(await screen.findByRole('option', {name: 'Прибор'})).not.toHaveAttribute('aria-disabled')
    expect(screen.getByRole('option', {name: 'Файл'})).toHaveAttribute('aria-disabled', 'true')
})

async function selectReceptionSource(panel: ReturnType<typeof within>, source: 'Прибор' | 'Файл') {
    await userEvent.click(panel.getByRole('combobox', {name: 'Данные'}))
    await userEvent.click(await screen.findByRole('option', {name: source}))
}

test.each([
    ['СТД-500', 21],
    ['СТД-510', 22],
] as const)('пакет из файла %s доступен только в режиме «Файл»', async (device, type) => {
    std500FileReceptionSupported = true
    std510FileReceptionSupported = true
    open(`/data-import?mode=receive&device=type%3A${type}`)
    const panel = within(await screen.findByRole('region', {name: `Приём с ${device}`}))
    const input = await screen.findByLabelText(`Файл измерений ${device}`)
    await selectReceptionSource(panel, 'Файл')
    await userEvent.upload(input, new File([new Uint8Array(418)], 'архив.std'))
    expect(await panel.findByText('архив.std')).toBeVisible()
    const view = panel.getByRole('button', {name: 'Просмотр'})
    const unpack = panel.getByRole('button', {name: 'Распаковка'})
    expect(view).toBeEnabled()
    expect(unpack).toBeEnabled()

    await selectReceptionSource(panel, 'Прибор')
    expect(view).toBeDisabled()
    expect(unpack).toBeDisabled()

    await selectReceptionSource(panel, 'Файл')
    expect(view).toBeEnabled()
    expect(unpack).toBeEnabled()
})

test('принимает файл СТД-500 с недоступным прибором и распаковывает его по команде', async () => {
    std500FileReceptionSupported = true
    std500UsbDiscoveryUnreachable = true
    const user = userEvent.setup()
    open('/data-import?mode=receive&device=type%3A21')
    const panel = within(await screen.findByRole('region', {name: 'Приём с СТД-500'}))
    const input = await screen.findByLabelText('Файл измерений СТД-500')
    const openFile = vi.spyOn(input, 'click')
    await user.click(panel.getByRole('combobox', {name: 'Данные'}))
    await user.click(await screen.findByRole('option', {name: 'Файл'}))
    await user.click(panel.getByRole('button', {name: 'Открыть файл СТД-500'}))
    expect(openFile).toHaveBeenCalledOnce()

    await user.upload(input, new File([new Uint8Array(418)], 'архив.std'))
    expect(await panel.findByText('архив.std')).toBeVisible()
    expect(panel.queryByRole('checkbox', {name: 'Автораспаковка'})).not.toBeInTheDocument()
    const fileActions = () =>
        commands
            .filter(({method}) => method === apiMethods.std500FileReceptionDecideRequest)
            .map(({data}) => data)
    const source = {hubUid: std500FileUploadId, snapshotSha256: captureSha}
    expect(fileActions()).toEqual([{...source, action: 'view', offset: 0}])

    await user.click(panel.getByRole('button', {name: 'Просмотр'}))
    const preview = within(await screen.findByRole('dialog', {name: 'Полученные данные СТД-500'}))
    expect(preview.getByText('Сигнал (2 отсч.)')).toBeVisible()
    await user.keyboard('{Escape}')

    const step = panel.getByRole('checkbox', {name: 'Пошаговая распаковка'})
    expect(step).toBeEnabled()
    await user.click(step)
    await user.click(panel.getByRole('button', {name: 'Распаковка'}))
    const unpack = within(await screen.findByRole('dialog', {name: 'Распаковка'}))
    expect(fileActions()).toEqual([
        {...source, action: 'view', offset: 0},
        {...source, action: 'inspect', recordId: '1'},
    ])
    await user.click(unpack.getByRole('button', {name: 'Распаковать'}))
    await waitFor(() => expect(panel.getByRole('button', {name: 'Распаковка'})).toBeDisabled())
    expect(fileActions().at(-1)).toEqual({
        ...source,
        action: 'save',
        recordId: '1',
        planSha256: captureSha,
    })
    expect(
        commands.some(
            ({method}) =>
                method === apiMethods.std500ModelReceptionPrepareRequest ||
                method === apiMethods.std500ModelAcquireAndPersistRequest ||
                method === apiMethods.std500ModelReceptionApplyRequest,
        ),
    ).toBe(false)
})

test('интерактивная автораспаковка СТД-500 останавливается на совпадении в архиве', async () => {
    capabilities = async () => ({
        frontendApiContractVersion: 1,
        stagedReceptionSupported: true,
        interactiveReceptionSupported: true,
    })
    open('/data-import?mode=receive&device=type%3A21')
    const reception = within(await screen.findByRole('region', {name: 'Приём с СТД-500'}))
    const interactive = reception.getByRole('checkbox', {name: 'Интерактивность'})
    await waitFor(() => expect(interactive).toBeEnabled())
    await userEvent.click(interactive)
    await userEvent.click(reception.getByRole('button', {name: /^Приём$/}))
    const dialog = within(await screen.findByRole('dialog', {name: 'Распаковка'}))
    expect(dialog.getByText('Точка 2')).toBeVisible()
    await userEvent.click(dialog.getByRole('button', {name: 'Нет'}))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(
        commands
            .filter(({method}) => method === apiMethods.std500ModelReceptionDecideRequest)
            .map(({data}) => data),
    ).toEqual([
        expect.objectContaining({recordId: 'first', action: 'advance'}),
        expect.objectContaining({recordId: 'second', action: 'advance'}),
        expect.objectContaining({recordId: 'second', action: 'keep', planSha256: 'A'.repeat(64)}),
    ])
    expect(
        commands.some(({method}) => method === apiMethods.std500ModelReceptionApplyRequest),
    ).toBe(false)
})

test('при выключенной автораспаковке СТД-500 принимает пакет без записи в базу', async () => {
    capabilities = async () => ({frontendApiContractVersion: 1, stagedReceptionSupported: true})
    std500FileReceptionSupported = true
    open('/data-import?mode=receive&device=type%3A21')
    const reception = within(await screen.findByRole('region', {name: 'Приём с СТД-500'}))
    const auto = reception.getByRole('checkbox', {name: 'Автораспаковка'})
    await waitFor(() => expect(auto).toBeEnabled())
    await userEvent.click(auto)
    expect(auto).not.toBeChecked()
    await userEvent.click(reception.getByRole('button', {name: /^Приём$/}))
    const unpack = reception.getByRole('button', {name: 'Распаковка'})
    await waitFor(() => expect(unpack).toBeEnabled())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(
        commands.some(({method}) => method === apiMethods.std500ModelReceptionApplyRequest),
    ).toBe(false)
    await selectReceptionSource(reception, 'Файл')
    expect(reception.getByRole('button', {name: 'Просмотр'})).toBeDisabled()
    expect(unpack).toBeDisabled()
    await selectReceptionSource(reception, 'Прибор')
    await userEvent.click(reception.getByRole('button', {name: 'Просмотр'}))
    const report = await screen.findByRole('dialog', {name: 'Полученные данные СТД-500'})
    expect(within(report).getByText('Точка 1')).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await userEvent.click(unpack)
    expect(await screen.findByText('Измерения сохранены.')).toBeVisible()
    expect(
        commands.filter(({method}) => method === apiMethods.std500ModelReceptionPrepareRequest),
    ).toHaveLength(1)
    expect(
        commands.find(({method}) => method === apiMethods.std500ModelReceptionApplyRequest)?.data,
    ).toEqual({uid: 12, measureRouteId: 8, batchId: std500BatchId})
})
test('пошагово сохраняет выбранную запись СТД-500 из одного считанного пакета', async () => {
    capabilities = async () => ({frontendApiContractVersion: 1, stagedReceptionSupported: true})
    open('/data-import?mode=receive&device=type%3A21')
    const reception = within(await screen.findByRole('region', {name: 'Приём с СТД-500'}))
    const step = reception.getByRole('checkbox', {name: 'Пошаговая распаковка'})
    await waitFor(() => expect(step).toBeEnabled())
    expect(screen.getByRole('checkbox', {name: 'Сохранить в файле'})).toBeEnabled()
    await userEvent.click(step)
    expect(step).toBeChecked()
    const auto = reception.getByRole('checkbox', {name: 'Автораспаковка'})
    expect(auto).toBeChecked()
    await userEvent.click(auto)
    await userEvent.click(reception.getByRole('button', {name: /^Приём$/}))
    const unpack = reception.getByRole('button', {name: 'Распаковка'})
    await waitFor(() => expect(unpack).toBeEnabled())
    await userEvent.click(unpack)
    const firstDialog = await screen.findByRole('dialog', {name: 'Пошаговая распаковка'})
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(firstDialog).not.toBeInTheDocument())
    std500ReadFailure = 'Повторный приём не удался'
    await userEvent.click(reception.getByRole('button', {name: /^Приём$/}))
    expect(await screen.findByText(/Повторный приём не удался/)).toBeVisible()
    await userEvent.click(reception.getByRole('button', {name: 'Распаковка'}))
    const dialog = within(await screen.findByRole('dialog', {name: 'Пошаговая распаковка'}))
    expect(dialog.getByText('Точка 1')).toBeVisible()
    expect(dialog.getByText('1.25')).toBeVisible()
    await userEvent.click(dialog.getByRole('button', {name: 'Пропустить'}))
    expect(dialog.getByText('Точка 2')).toBeVisible()
    expect(dialog.getByText('Пик-фактор')).toBeVisible()
    await userEvent.click(dialog.getByRole('button', {name: 'Сохранить запись'}))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(
        commands
            .filter(({method}) => /^std500ModelReception/.test(method))
            .map(({method, data}) => ({method, data})),
    ).toEqual([
        {
            method: apiMethods.std500ModelReceptionPrepareRequest,
            data: {uid: 12, measureRouteId: 8, includeSignal: true},
        },
        {
            method: apiMethods.std500ModelReceptionPrepareRequest,
            data: {uid: 12, measureRouteId: 8, includeSignal: true},
        },
        {
            method: apiMethods.std500ModelReceptionApplyRequest,
            data: {uid: 12, measureRouteId: 8, batchId: std500BatchId, recordId: 'second'},
        },
    ])
})

test('закрывает пошаговую распаковку СТД-500, когда требуется перечитать маршрут', async () => {
    capabilities = async () => ({frontendApiContractVersion: 1, stagedReceptionSupported: true})
    const failure = 'STD500_RECEPTION_OWNERSHIP_CHANGED: прочитайте маршрут заново'
    std500ApplyFailure = failure
    open('/data-import?mode=receive&device=type%3A21')
    const reception = within(await screen.findByRole('region', {name: 'Приём с СТД-500'}))
    const step = reception.getByRole('checkbox', {name: 'Пошаговая распаковка'})
    await waitFor(() => expect(step).toBeEnabled())
    await userEvent.click(step)
    await userEvent.click(reception.getByRole('checkbox', {name: 'Автораспаковка'}))
    const receive = reception.getByRole('button', {name: /^Приём$/})
    const unpack = reception.getByRole('button', {name: 'Распаковка'})
    await userEvent.click(receive)
    await waitFor(() => expect(unpack).toBeEnabled())
    await userEvent.click(unpack)
    const dialog = within(await screen.findByRole('dialog', {name: 'Пошаговая распаковка'}))
    await userEvent.click(dialog.getByRole('button', {name: 'Сохранить запись'}))
    expect(await screen.findByText(failure)).toBeVisible()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(receive).toBeEnabled())
    await userEvent.click(receive)
    await waitFor(() => expect(unpack).toBeEnabled())
    await userEvent.click(unpack)
    expect(await screen.findByRole('dialog', {name: 'Пошаговая распаковка'})).toBeVisible()
    expect(
        commands.filter(({method}) => method === apiMethods.std500ModelReceptionPrepareRequest),
    ).toHaveLength(2)
})

test('скачивает файл СТД-500 один раз и повторяет сохранение того же пакета после ошибки', async () => {
    capabilities = async () => ({frontendApiContractVersion: 1, stagedReceptionSupported: true})
    std500ApplyFailure = 'Повторите сохранение'
    const createObjectURL = vi.fn<typeof URL.createObjectURL>(() => 'blob:std500')
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    class DownloadURL extends URL {
        static createObjectURL = createObjectURL
        static revokeObjectURL = vi.fn<typeof URL.revokeObjectURL>()
    }
    vi.stubGlobal('URL', DownloadURL)
    try {
        open('/data-import?mode=receive&device=type%3A21')
        const reception = within(await screen.findByRole('region', {name: 'Приём с СТД-500'}))
        const saveFile = reception.getByRole('checkbox', {name: 'Сохранить в файле'})
        await waitFor(() => expect(saveFile).toBeEnabled())
        await userEvent.click(saveFile)
        expect(saveFile).toBeChecked()
        const receive = screen.getByRole('button', {name: /^Приём$/})
        await userEvent.click(receive)
        expect(await screen.findByText('Повторите сохранение')).toBeVisible()
        await waitFor(() => expect(receive).toBeEnabled())
        await userEvent.click(receive)
        const view = reception.getByRole('button', {name: 'Просмотр'})
        await waitFor(() => expect(view).toBeEnabled())
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        await userEvent.click(view)
        const report = within(
            await screen.findByRole('dialog', {name: 'Полученные данные СТД-500'}),
        )
        expect(report.getByText('Точка 1')).toBeVisible()
        expect(report.getByText('2.5')).toBeVisible()
        expect(createObjectURL).toHaveBeenCalledWith(expect.objectContaining({size: 65537}))
        expect(createObjectURL).toHaveBeenCalledTimes(1)
        expect(click.mock.instances[0]).toHaveAttribute('download', 'СТД-500.std')
        expect(
            commands
                .filter(({method}) => /^std500ModelReception/.test(method))
                .map(({method, data}) => ({method, data})),
        ).toEqual([
            {
                method: apiMethods.std500ModelReceptionPrepareRequest,
                data: {uid: 12, measureRouteId: 8, includeSignal: true},
            },
            {
                method: apiMethods.std500ModelReceptionExportRequest,
                data: {uid: 12, measureRouteId: 8, batchId: std500BatchId, pageIndex: 0},
            },
            {
                method: apiMethods.std500ModelReceptionExportRequest,
                data: {uid: 12, measureRouteId: 8, batchId: std500BatchId, pageIndex: 1},
            },
            {
                method: apiMethods.std500ModelReceptionApplyRequest,
                data: {uid: 12, measureRouteId: 8, batchId: std500BatchId},
            },
            {
                method: apiMethods.std500ModelReceptionApplyRequest,
                data: {uid: 12, measureRouteId: 8, batchId: std500BatchId},
            },
        ])
    } finally {
        click.mockRestore()
        vi.unstubAllGlobals()
    }
})

test('записывает СТД-500 в базу при ошибке файла и повторяет только файловое сохранение', async () => {
    capabilities = async () => ({frontendApiContractVersion: 1, stagedReceptionSupported: true})
    type DesktopApi = NonNullable<typeof window.desktop>
    const folder = {id: 'selected-folder', path: 'C:\\Приём\\СТД-500'}
    const pick = vi
        .fn<NonNullable<DesktopApi['pickStd500ExportFolder']>>()
        .mockResolvedValueOnce(folder)
        .mockResolvedValue(null)
    const save = vi
        .fn<NonNullable<DesktopApi['saveStd500ExportFile']>>()
        .mockRejectedValueOnce(new Error('Папка недоступна'))
        .mockResolvedValue(undefined)
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click')
    vi.stubGlobal('Blob', NodeBlob)
    vi.stubGlobal('desktop', {
        getNatsServer: async () => undefined,
        getNatsAuth: async () => undefined,
        pickStd500ExportFolder: pick,
        saveStd500ExportFile: save,
    } satisfies DesktopApi)

    try {
        open('/data-import?mode=receive&device=type%3A21')
        const reception = within(await screen.findByRole('region', {name: 'Приём с СТД-500'}))
        const pickerName = 'Выбрать папку для файла СТД-500'
        expect(reception.getByRole('button', {name: pickerName})).toBeDisabled()
        const saveFile = reception.getByRole('checkbox', {name: 'Сохранить в файле'})
        await waitFor(() => expect(saveFile).toBeEnabled())
        await userEvent.click(saveFile)
        const picker = reception.getByRole('button', {name: pickerName})
        await userEvent.click(picker)
        expect(await reception.findByText(folder.path)).toBeVisible()
        await userEvent.click(picker)
        expect(reception.getByText(folder.path)).toBeVisible()
        expect(pick).toHaveBeenCalledTimes(2)
        expect(save).not.toHaveBeenCalled()

        const receive = screen.getByRole('button', {name: /^Приём$/})
        await userEvent.click(receive)
        expect(await screen.findByText(/Папка недоступна/)).toBeVisible()
        expect(click).not.toHaveBeenCalled()
        expect(await screen.findByText('Измерения сохранены.')).toBeInTheDocument()
        expect(
            commands.filter(({method}) => method === apiMethods.std500ModelReceptionApplyRequest),
        ).toHaveLength(1)
        await waitFor(() => expect(receive).toBeEnabled())
        await userEvent.click(receive)
        const view = reception.getByRole('button', {name: 'Просмотр'})
        await waitFor(() => expect(view).toBeEnabled())
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        await userEvent.click(view)
        expect(await screen.findByRole('dialog', {name: 'Полученные данные СТД-500'})).toBeVisible()
        expect(save).toHaveBeenCalledTimes(2)
        const written = save.mock.lastCall?.[0]
        expect(written).toMatchObject({folderId: folder.id, fileName: 'СТД-500.std'})
        const bytes = written ? new Uint8Array(written.bytes) : new Uint8Array()
        expect(bytes.byteLength).toBe(65537)
        expect(bytes[0]).toBe(97)
        expect(bytes[65536]).toBe(98)
        expect(
            commands.filter(({method}) => method === apiMethods.std500ModelReceptionPrepareRequest),
        ).toHaveLength(1)
        expect(
            commands.filter(({method}) => method === apiMethods.std500ModelReceptionApplyRequest),
        ).toHaveLength(1)
        expect(click).not.toHaveBeenCalled()
    } finally {
        click.mockRestore()
        vi.unstubAllGlobals()
    }
})

test.each([true, false])(
    'считывает СТД-500 по действующей привязке с выгрузкой сигналов %s',
    async (includeSignal) => {
        open('/data-import?mode=receive&device=type%3A21')
        const reception = await screen.findByRole('region', {name: 'Приём с СТД-500'})
        const panel = screen.getByRole('tabpanel', {name: 'Приём'})
        const option = within(reception).getByRole('checkbox', {name: 'Выгружать сигналы'})
        expect(option).toBeChecked()
        if (!includeSignal) await userEvent.click(option)
        const receive = await screen.findByRole('button', {name: /^Приём$/})
        await waitFor(() => expect(receive).toBeEnabled())
        expect(
            within(panel).queryByRole('combobox', {name: /Каналы|Маршрут/}),
        ).not.toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Маршрут в анализатор'})).not.toBeInTheDocument()
        await userEvent.click(receive)
        const view = within(reception).getByRole('button', {name: 'Просмотр'})
        await waitFor(() => expect(view).toBeEnabled())
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        await userEvent.click(view)
        const dialog = await screen.findByRole('dialog', {name: 'Полученные данные СТД-500'})
        expect(within(dialog).getByText('Точка 1')).toBeVisible()
        expect(within(dialog).getByText('1.873374')).toBeVisible()
        expect(within(dialog).getByText('Вертикальное')).toBeVisible()
        expect(within(dialog).getAllByText('Не совпадает')).toHaveLength(2)
        expect(within(dialog).getByText('Технический отчёт (JSON)')).toBeVisible()
        expect(within(dialog).getByText(/контрольная сумма/)).toBeVisible()
        await userEvent.click(within(dialog).getByRole('button', {name: 'Закрыть'}))
        expect(dialog).not.toBeInTheDocument()
        expect(
            commands.filter((item) =>
                [
                    apiMethods.portableDeviceDiscoveryRequest,
                    apiMethods.getMeasureRouteDeviceBindings,
                    apiMethods.std500ModelAcquireAndPersistRequest,
                ].some((method) => method === item.method),
            ),
        ).toEqual([
            expect.objectContaining({
                method: apiMethods.portableDeviceDiscoveryRequest,
                data: {deviceType: 'STD500'},
            }),
            expect.objectContaining({
                method: apiMethods.portableDeviceDiscoveryRequest,
                data: {deviceType: 'STD500'},
            }),
            expect.objectContaining({
                method: apiMethods.getMeasureRouteDeviceBindings,
                data: {deviceType: 'STD500', deviceKey: '787'},
            }),
            expect.objectContaining({
                method: apiMethods.std500ModelAcquireAndPersistRequest,
                data: {
                    uid: 12,
                    measureRouteId: 8,
                    persist: true,
                    ...(includeSignal ? {} : {includeSignal: false}),
                },
            }),
        ])
        expect(commands.some(({method}) => method === apiMethods.getMeasureRoutes)).toBe(false)
    },
)

test.each([
    {count: 0, message: 'У подключённого СТД-500 нет действующей привязки маршрута.'},
    {count: 2, message: 'У подключённого СТД-500 найдено несколько действующих привязок маршрута.'},
])(
    'не запрашивает запись СТД-500 при числе действующих привязок $count',
    async ({count, message}) => {
        std500Bindings = Array.from({length: count}, (_, index) => ({
            ...std500Binding,
            measureRouteId: index + 8,
        }))
        open('/data-import?mode=receive&device=type%3A21')
        const reception = within(await screen.findByRole('region', {name: 'Приём с СТД-500'}))
        const receive = reception.getByRole('button', {name: /^Приём$/})
        await waitFor(() => expect(receive).toBeEnabled())
        await userEvent.click(receive)
        expect(await screen.findByText(message, {exact: false})).toBeVisible()
        expect(
            commands.some(({method}) => method === apiMethods.std500ModelAcquireAndPersistRequest),
        ).toBe(false)
    },
)

async function addRoute() {
    const add = await screen.findByRole('button', {name: 'Добавить маршрут'})
    await waitFor(() => expect(add).toBeEnabled())
    await userEvent.click(add)
}

test('переключает интерактивность и сохранение файла в карточке СТД-510', async () => {
    std510AutomaticUnpackSupported = true
    open('/data-import?mode=receive&device=type%3A22')
    const panel = within(await screen.findByRole('region', {name: 'Приём с СТД-510'}))
    const interactive = panel.getByRole('checkbox', {name: 'Интерактивность'})
    const save = panel.getByRole('checkbox', {name: 'Сохранить в файле'})
    await waitFor(() => expect(interactive).toBeEnabled())
    expect(interactive).not.toBeChecked()
    await userEvent.click(interactive)
    expect(interactive).toBeChecked()
    expect(save).toBeChecked()
    await userEvent.click(save)
    expect(save).not.toBeChecked()
})

test('загружает файл СТД-510 для просмотра и ручной распаковки без обращения к прибору', async () => {
    std510FileReceptionSupported = true
    std510UsbDiscoveryUnreachable = true
    const user = userEvent.setup()
    open('/data-import?mode=receive&device=type%3A22')
    const panel = within(await screen.findByRole('region', {name: 'Приём с СТД-510'}))
    await screen.findByLabelText('Файл измерений СТД-510')
    await user.click(panel.getByRole('combobox', {name: 'Данные'}))
    await user.click(await screen.findByRole('option', {name: 'Файл'}))
    const file = new File([new Uint8Array(418)], 'архив.std')
    await user.upload(screen.getByLabelText('Файл измерений СТД-510'), file)
    expect(await panel.findByText('архив.std')).toBeVisible()
    expect(panel.queryByRole('checkbox', {name: 'Автораспаковка'})).not.toBeInTheDocument()
    expect(panel.queryByRole('checkbox', {name: 'Сохранить в файле'})).not.toBeInTheDocument()
    expect(
        commands.filter(({method}) => method === apiMethods.portableDeviceAcquisitionRequest),
    ).toEqual([])
    expect(
        commands.filter(({method}) => method === apiMethods.portableModelSourceLegacyUnpackRequest),
    ).toEqual([])
    await user.click(panel.getByRole('button', {name: 'Распаковка'}))
    await waitFor(() =>
        expect(commands).toContainEqual(
            expect.objectContaining({
                method: apiMethods.portableModelSourceLegacyUnpackRequest,
                data: expect.objectContaining({
                    hubUid: std510FileUploadId,
                    snapshotSha256: captureSha,
                    action: 'start',
                }),
            }),
        ),
    )
})

test.each([true, false])(
    'принимает внемаршрутные измерения СТД-510 (автораспаковка: %s)',
    async (autoUnpack) => {
        std510FileReceptionSupported = true
        open('/data-import?mode=receive&device=type%3A22')
        const panel = within(await screen.findByRole('region', {name: 'Приём с СТД-510'}))
        const autoUnpackOption = panel.getByRole('checkbox', {name: 'Автораспаковка'})
        if (!autoUnpack) await userEvent.click(autoUnpackOption)
        await userEvent.click(panel.getByRole('checkbox', {name: 'Выгружать сигналы'}))
        await userEvent.click(panel.getByRole('button', {name: 'Приём'}))
        const dialog = within(await screen.findByRole('dialog', {name: 'Маршруты'}))
        await userEvent.click(dialog.getByRole('checkbox', {name: /ВНЕ МАРШРУТА/}))
        await userEvent.click(dialog.getByRole('button', {name: 'Принять'}))
        await waitFor(() => expect(panel.getByRole('button', {name: 'Просмотр'})).toBeEnabled())
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
        const unpackCommands = () =>
            commands
                .filter(({method}) => method === apiMethods.portableModelSourceLegacyUnpackRequest)
                .map(({data}) => data)
        const start = expect.objectContaining({
            snapshotSha256: captureSha,
            action: 'start',
            stepByStep: false,
        })
        expect(unpackCommands()).toEqual(autoUnpack ? [start] : [])
        const unpack = panel.getByRole('button', {name: 'Распаковка'})
        await selectReceptionSource(panel, 'Файл')
        expect(panel.getByRole('button', {name: 'Просмотр'})).toBeDisabled()
        expect(unpack).toBeDisabled()
        await selectReceptionSource(panel, 'Прибор')
        if (!autoUnpack) await userEvent.click(unpack)
        await waitFor(() => expect(panel.getByRole('button', {name: 'Просмотр'})).toBeEnabled())
        await userEvent.click(panel.getByRole('button', {name: 'Просмотр'}))
        const preview = within(await screen.findByRole('dialog', {name: 'Просмотр'}))
        expect(preview.getByText('Сохранена')).toBeVisible()
        expect(preview.queryByRole('button', {name: 'Файл'})).not.toBeInTheDocument()
        expect(
            screen
                .getAllByText('Часть данных не считана')
                .some((item) => item.closest('[role=dialog]')),
        ).toBe(true)
        expect(commands).toContainEqual(
            expect.objectContaining({
                method: apiMethods.portableDeviceAcquisitionRequest,
                data: expect.objectContaining({
                    deviceRequest: expect.objectContaining({
                        mode: 'physical-measurement-snapshot-readonly-v1',
                        includeSignal: false,
                        selectedRoutes: [],
                        includeUnrouted: true,
                    }),
                }),
            }),
        )
        expect(unpackCommands()).toEqual([
            start,
            expect.objectContaining({snapshotSha256: captureSha, action: 'view'}),
        ])
    },
)

async function receiveStd510ForPreview() {
    open('/data-import?mode=receive&device=type%3A22')
    const panel = within(await screen.findByRole('region', {name: 'Приём с СТД-510'}))
    await userEvent.click(panel.getByRole('checkbox', {name: 'Автораспаковка'}))
    await userEvent.click(panel.getByRole('button', {name: 'Приём'}))
    const inventory = within(await screen.findByRole('dialog', {name: 'Маршруты'}))
    await userEvent.click(inventory.getByRole('checkbox', {name: /ВНЕ МАРШРУТА/}))
    await userEvent.click(inventory.getByRole('button', {name: 'Принять'}))
    const view = panel.getByRole('button', {name: 'Просмотр'})
    await waitFor(() => expect(view).toBeEnabled())
    return view
}

test('выбирает одноимённые записи СТД-510 отдельно и сбрасывает выбор при переходе страницы', async () => {
    const sameName = {
        ...std510SavedRecord,
        sourceKey: 'two',
        functionTypeCode: 3,
        measurementModeCode: 47,
        unitsCode: 4,
        status: 'SKIPPED' as const,
        targetIssue: 'TARGET_POINT_UNAVAILABLE',
    }
    const unknownAggregate = {
        ...std510SavedRecord,
        sourceKey: 'unassigned',
        source: {unitId: null, pointNo: 0, directionCode: 0},
        proposedTarget: null,
        status: 'DECISION_REQUIRED' as const,
        reason: 'MISSING_AGGREGATE',
    }
    std510PreviewPages.set(0, {
        status: 'NOT_STARTED',
        measurementCount: 101,
        totalRecords: 101,
        nextOffset: 100,
        records: [
            {
                ...std510SavedRecord,
                upperFrequencyHz: 500,
                measurementModeCode: 2,
                filterFrequencyHz: 2.5,
                sampleCount: 512,
                status: 'READY',
                proposedTarget: {uid: 13, unitId: 'VENT', pointNo: 3, directionCode: 4},
            },
            sameName,
            unknownAggregate,
            ...Array.from({length: 97}, (_, index) => ({
                ...std510SavedRecord,
                sourceKey: `record-${index}`,
                source: {unitId: 'NASOS', pointNo: index + 2, directionCode: 1},
            })),
        ],
    })
    std510PreviewPages.set(100, {
        status: 'NOT_STARTED',
        measurementCount: 101,
        totalRecords: 101,
        records: [
            {
                ...std510SavedRecord,
                sourceKey: 'next-page',
                source: {unitId: 'VENT', pointNo: 3, directionCode: 4},
                proposedTarget: null,
                functionTypeCode: 3,
                measurementModeCode: 23,
                unitsCode: 16,
                filterFrequencyHz: 0,
            },
        ],
    })
    const view = await receiveStd510ForPreview()
    await userEvent.click(view)
    const preview = within(await screen.findByRole('dialog', {name: 'Просмотр'}))
    const details = () => within(preview.getByRole('region', {name: 'Запись'}))
    const first = preview.getByRole('button', {name: '01вNASOS', pressed: true})
    const second = preview.getByRole('button', {name: '01вNASOS', pressed: false})
    expect(details().getByText('NASOS')).toBeVisible()
    expect(details().getByText('Готова к сохранению')).toBeVisible()
    expect(details().getByText('Огибающая')).toBeVisible()
    expect(details().getByText('500 Гц')).toBeVisible()
    expect(details().getByText('2,5 Гц')).toBeVisible()
    expect(details().getByText('512')).toBeVisible()
    expect(details().getByText('VENT, опора 3, Осевое')).toBeVisible()
    await userEvent.click(second)
    expect(second).toHaveAttribute('aria-pressed', 'true')
    expect(first).toHaveAttribute('aria-pressed', 'false')
    expect(details().getByText('Пропущена')).toBeVisible()
    expect(details().getByText('Размах 1fo')).toBeVisible()
    expect(details().getByText('Опора недоступна')).toBeVisible()
    expect(details().queryByText('Число отсчётов')).not.toBeInTheDocument()
    expect(details().queryByText('Верхняя частота')).not.toBeInTheDocument()
    await userEvent.click(preview.getByRole('button', {name: 'Имя не определено'}))
    expect(details().getByText('Агрегат не указан')).toBeVisible()
    await userEvent.click(preview.getByRole('button', {name: 'Далее'}))
    expect(await preview.findByRole('button', {name: '03оVENT'})).toHaveAttribute(
        'aria-pressed',
        'true',
    )
    expect(details().getByText('VENT')).toBeVisible()
    expect(details().getByText('Частота')).toBeVisible()
    expect(details().getByText('Частота, Гц')).toBeVisible()
    expect(details().getByText('0 Гц')).toBeVisible()
    expect(details().queryByText('Агрегат не указан')).not.toBeInTheDocument()
    await userEvent.click(preview.getByRole('button', {name: 'Выход'}))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const actions = () =>
        commands
            .filter(({method}) => method === apiMethods.portableModelSourceLegacyUnpackRequest)
            .map(({data}) => data)
    expect(actions()).toEqual([
        expect.objectContaining({action: 'view', offset: 0, limit: 100}),
        expect.objectContaining({action: 'view', offset: 100, limit: 100}),
    ])
    await userEvent.click(view)
    const reopened = within(await screen.findByRole('dialog', {name: 'Просмотр'}))
    expect(reopened.getAllByRole('button', {name: '01вNASOS'})[0]).toHaveAttribute(
        'aria-pressed',
        'true',
    )
    await userEvent.click(reopened.getByRole('button', {name: 'Файл'}))
    await waitFor(() =>
        expect(actions().at(-1)).toMatchObject({
            action: 'start',
            snapshotSha256: captureSha,
            stepByStep: false,
        }),
    )
})

test('для пустого приёма показывает пустой список и сохраняет выход из просмотра СТД-510', async () => {
    std510PreviewPages.set(0, {
        status: 'NO_MEASUREMENTS',
        measurementCount: 0,
        totalRecords: 0,
        records: [],
    })
    await userEvent.click(await receiveStd510ForPreview())
    const preview = within(await screen.findByRole('dialog', {name: 'Просмотр'}))
    expect(preview.getByText('Нет записей для просмотра')).toBeVisible()
    expect(preview.queryByRole('region', {name: 'Запись'})).not.toBeInTheDocument()
    expect(preview.getByRole('button', {name: 'Выход'})).toBeEnabled()
})

test('открывает «Маршруты» по умолчанию и запоминает «Приём» отдельно для пользователя', async () => {
    const router = open('/data-import')
    expect(await screen.findByRole('tabpanel', {name: 'Маршруты'})).toBeVisible()
    await userEvent.click(screen.getByRole('tab', {name: 'Приём'}))
    expect(screen.getByRole('tabpanel', {name: 'Приём'})).toBeVisible()
    await act(() => router.navigate(-1))
    expect(screen.getByRole('tabpanel', {name: 'Маршруты'})).toBeVisible()
    await act(() => router.navigate(1))
    expect(screen.getByRole('tabpanel', {name: 'Приём'})).toBeVisible()
    await act(() => router.navigate('/'))
    act(() => useSessionStore.getState().clearSession())
    act(() => {
        useSessionStore
            .getState()
            .setSession({user: {id: 2, login: 'other', name: 'Другой оператор'}, token: 'test'})
    })
    await act(() => router.navigate('/data-import'))
    expect(await screen.findByRole('tabpanel', {name: 'Маршруты'})).toBeVisible()
    act(() => {
        useSessionStore
            .getState()
            .setSession({user: {id: 1, login: 'test', name: 'Оператор'}, token: 'test'})
    })
    await act(() => router.navigate('/data-import'))
    expect(await screen.findByRole('tabpanel', {name: 'Приём'})).toBeVisible()
    await act(() => router.navigate('/data-import?mode=routes'))
    expect(screen.getByRole('tabpanel', {name: 'Маршруты'})).toBeVisible()
    expect(commands.some((command) => command.method.includes('Acquisition'))).toBe(false)
})

test.each([
    ['Falcon', 16],
    ['STD-510', 22],
])('выбирает %s из каталога типов и сохраняет выбор между вкладками', async (name, typeCode) => {
    const router = open('/data-import?mode=receive&node=unit%3A12&route=8')
    const panel = await screen.findByRole('tabpanel', {name: 'Приём'})
    const analyzer = await screen.findByText('STD-500', {exact: true})
    expect(analyzer).toBeVisible()
    expect(within(panel).queryByRole('combobox', {name: 'Каналы'})).not.toBeInTheDocument()
    const header = screen.getByRole('heading', {name: 'Приём данных', level: 1}).closest('header')!
    await waitFor(() => expect(within(panel).getByRole('button', {name: 'Приём'})).toBeEnabled())
    expect(
        within(header).queryByRole('button', {name: /Просмотр|Распаковка|Сохранить/}),
    ).not.toBeInTheDocument()
    expect(within(panel).queryByRole('combobox', {name: 'Маршрут'})).not.toBeInTheDocument()
    expect(within(panel).queryByRole('button', {name: 'Маршрут'})).not.toBeInTheDocument()
    expect(commands.map(({method}) => method)).not.toContain(apiMethods.getMeasureRoutes)
    await userEvent.click(screen.getByRole('combobox', {name: 'Анализатор'}))
    await userEvent.click(await screen.findByRole('option', {name}))
    expect(screen.getByRole('combobox', {name: 'Анализатор'})).toHaveTextContent(name)
    expect(within(panel).queryByRole('group', {name: 'Маршруты на Falcon'})).not.toBeInTheDocument()
    expect(within(panel).queryByRole('combobox', {name: 'Каналы'})).not.toBeInTheDocument()
    expect(within(header).queryByRole('button', {name: 'Приём'})).not.toBeInTheDocument()
    expect(within(panel).getByRole('button', {name: 'Приём'})).toHaveProperty(
        'disabled',
        typeCode !== 22,
    )
    await userEvent.click(screen.getByRole('tab', {name: 'Маршруты'}))
    expect(new URLSearchParams(router.state.location.search).get('device')).toBe(`type:${typeCode}`)
    expect(screen.getByRole('combobox', {name: 'Анализатор'})).toHaveTextContent(name)
    await act(() => router.navigate('/routes'))
    expect(await screen.findByText(`Выбранный прибор — ${name}`)).toBeVisible()
    expect(commands.some((command) => command.method.includes('Acquisition'))).toBe(false)
})

test('на вкладке «Приём» сообщает о сбое реестра и позволяет загрузить его снова', async () => {
    applicationDevices = async () => {
        throw new Error('Реестр недоступен')
    }
    open('/data-import?mode=receive')
    expect(await screen.findByText('Не удалось загрузить реестр приборов')).toBeVisible()
    applicationDevices = async () => applicationRegistry
    await userEvent.click(screen.getByRole('button', {name: 'Повторить'}))
    expect(await screen.findByText('STD-500', {exact: true})).toBeVisible()
})

test('выбирает СТД-500 в «Приёме», если прибор из ссылки больше недоступен', async () => {
    open('/data-import?mode=receive&device=999')
    expect(await screen.findByText('STD-500', {exact: true})).toBeVisible()
    await userEvent.click(screen.getByRole('tab', {name: 'Маршруты'}))
    expect(screen.getByRole('combobox', {name: 'Анализатор'})).toHaveTextContent(/^STD-500$/)
})

test('показывает текущий анализатор в редакторе и восстанавливает выбор в маршрутах прибора', async () => {
    const user = userEvent.setup()
    const router = open('/data-import?node=unit%3A12')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(await screen.findByRole('option', {name: 'STD-500'}))
    await act(() => router.navigate('/routes'))
    expect(await screen.findByText('Выбранный прибор — STD-500')).toBeVisible()
    await act(() => router.navigate('/data-import'))
    expect(await screen.findByRole('combobox', {name: 'Анализатор'})).toHaveTextContent(/^STD-500$/)
    await user.click(screen.getByRole('combobox', {name: 'Анализатор'}))
    await user.click(screen.getByRole('option', {name: 'Выберите анализатор'}))
    await act(() => router.navigate('/routes'))
    expect(await screen.findByText('Прибор не выбран')).toBeVisible()
})

test('сохраняет выбранный тип, исчезнувший из реестра, при возврате из маршрутов', async () => {
    const user = userEvent.setup()
    const router = open('/data-import?mode=receive')
    await user.click(await screen.findByRole('combobox', {name: 'Анализатор'}))
    await user.click(await screen.findByRole('option', {name: 'Falcon'}))

    await act(() => router.navigate('/routes'))
    expect(await screen.findByText('Выбранный прибор — Falcon')).toBeVisible()
    applicationDevices = async () =>
        applicationRegistry.filter(({deviceType}) => deviceType !== 'FALCON')
    await act(() =>
        queryClient.invalidateQueries({queryKey: queryKeys.applicationAnalyzers, exact: true}),
    )
    expect(screen.getByText('Выбранный прибор — Falcon')).toBeVisible()

    await act(() => router.navigate('/data-import?mode=receive'))
    expect(await screen.findByRole('combobox', {name: 'Анализатор'})).toHaveTextContent(/^Falcon$/)
    await user.click(screen.getByRole('tab', {name: 'Маршруты'}))
    expect(await screen.findByRole('button', {name: 'Проверить подключение'})).toBeVisible()
    expect(screen.getByRole('combobox', {name: 'Анализатор'})).toHaveTextContent(/^Falcon$/)
    expect(screen.getByRole('button', {name: 'Прочитать каталог'})).toBeDisabled()
    expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeDisabled()
})

test('пустой реестр маршрутов не дополняется моковым прибором вкладки «Приём»', async () => {
    devices = async () => []
    applicationDevices = async () => []
    const router = open('/data-import?device=model:FALCON&source=files&mode=routes')
    expect(await screen.findByText('Нет доступных анализаторов.')).toBeVisible()
    const analyzer = screen.getByRole('combobox', {name: 'Анализатор'})
    expect(analyzer).toHaveTextContent('Выберите анализатор')
    await userEvent.click(analyzer)
    expect(screen.getAllByRole('option')).toHaveLength(1)
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('option', {name: 'Onyx'})).not.toBeInTheDocument()
    expect(screen.getByRole('tab', {name: 'Маршруты'})).toHaveAttribute('aria-selected', 'true')
    await userEvent.click(screen.getByRole('tab', {name: 'Приём'}))
    expect(
        screen.queryByRole('heading', {name: 'Приём акустических данных'}),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('combobox', {name: 'Анализатор'})).toHaveTextContent(
        'Выберите анализатор',
    )
    await act(() => router.navigate(-1))
    expect(screen.getByRole('tab', {name: 'Маршруты'})).toHaveAttribute('aria-selected', 'true')
})

test('клавиатурный выбор вкладки сохраняет фокус для следующего перехода', async () => {
    const user = userEvent.setup()
    open()
    await screen.findByRole('tabpanel', {name: 'Приём'})
    screen.getByRole('tab', {name: 'Маршруты'}).focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('tab', {name: 'Маршруты'})).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', {name: 'Приём'})).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('tabpanel', {name: 'Приём'})).toBeVisible()
    expect(screen.getByRole('tab', {name: 'Приём'})).toHaveFocus()
})

test('список содержит только четыре серверных типа без серийных имён физических приборов', async () => {
    open('/data-import?mode=receive')
    await screen.findByText('STD-500', {exact: true})
    await userEvent.click(screen.getByRole('combobox', {name: 'Анализатор'}))
    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual([
        'Выберите анализатор',
        'Falcon',
        'STD-3300',
        'STD-500',
        'STD-510',
    ])
    expect(
        commands
            .filter((command) => command.method === apiMethods.getDevices)
            .every((command) => (command.data as {scope?: string})?.scope === 'types'),
    ).toBe(true)
})

test('тип СТД-500 позволяет передать один маршрут через модельный контракт', async () => {
    capabilities = async () => ({
        frontendApiContractVersion: 1,
        modelOnlyWorkflowSupported: true,
        productionUploadPrepareExecuteSupported: true,
    })
    open('/data-import?mode=routes&node=unit%3A12&device=type%3A21&route=8')
    await addRoute()
    await waitFor(() =>
        expect(screen.getByRole('button', {name: 'Маршрут в анализатор'})).toBeEnabled(),
    )
    expect(screen.getByRole('button', {name: 'Маршрут из анализатора'})).toBeDisabled()
    expect(screen.queryByRole('button', {name: 'Приём'})).not.toBeInTheDocument()
    expect(screen.queryByRole('checkbox', {name: 'Выгружать сигналы'})).not.toBeInTheDocument()
    expect(screen.getByRole('button', {name: 'Маршрут добавлен'})).toBeDisabled()
    expect(screen.getByLabelText('Название маршрута анализатора')).toHaveValue('Маршрут')
    expect(screen.getByRole('combobox', {name: 'Анализатор'})).toHaveTextContent('STD-500')
    expect(commands.some((command) => /Acquisition|Execute/.test(command.method))).toBe(false)
    expect(
        commands
            .filter((command) => command.method === apiMethods.getDevices)
            .every((command) => (command.data as {scope?: string})?.scope === 'types'),
    ).toBe(true)
    await userEvent.click(screen.getByRole('button', {name: 'Проверить маршрут'}))
    expect(await screen.findByText('Маршрут проверен, анализатор подключён')).toBeVisible()
    expect(
        within(screen.getByRole('tabpanel', {name: 'Маршруты'})).queryByText(
            'Маршрут проверен, анализатор подключён',
        ),
    ).not.toBeInTheDocument()
    expect(commands.some((command) => /Execute/.test(command.method))).toBe(false)
    await userEvent.click(screen.getByRole('button', {name: 'Маршрут в анализатор'}))
    expect(await screen.findByText('Маршрут загружен в анализатор.')).toBeVisible()
    expect(
        commands.filter(
            (command) => command.method === apiMethods.std500ModelRouteUploadPrepareRequest,
        ),
    ).toHaveLength(2)
    expect(
        commands.filter(
            (command) => command.method === apiMethods.std500ModelRouteUploadExecuteRequest,
        ),
    ).toHaveLength(1)
})

test('Falcon показывает переключатели приёма в состояниях Legacy', async () => {
    const user = userEvent.setup()
    open('/data-import?mode=receive&device=type:16')
    await screen.findByRole('button', {name: 'Проверить подключение'})
    expect(
        screen.queryByRole('heading', {name: 'Приём акустических данных'}),
    ).not.toBeInTheDocument()

    for (const name of ['Сохранить в файле', 'Автораспаковка', 'Интерактивность']) {
        const option = screen.getByRole('checkbox', {name})
        expect(option).toBeEnabled()
        expect(option).toBeChecked()
        await user.click(option)
        expect(option).not.toBeChecked()
    }
    const route = screen.getByRole('checkbox', {name: 'Приём с маршрутом'})
    expect(route).toBeDisabled()
    expect(route).not.toBeChecked()
    const step = screen.getByRole('checkbox', {name: 'Пошаговая распаковка'})
    expect(step).toBeDisabled()
    expect(step).not.toBeChecked()
})
