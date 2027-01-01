import {spawn, type ChildProcessWithoutNullStreams} from 'node:child_process'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import {createInterface} from 'node:readline'

import {QueryClient, QueryClientProvider} from '@tanstack/react-query'
import {render, screen, waitFor, within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {afterAll, beforeAll, expect, test, vi} from 'vitest'

import {apiMethods, diezApi} from '@/shared/api'
import {Button} from '@/shared/ui/button'

import {useStd510InteractiveReception} from '../hooks/useStd510InteractiveReception'
import {Std510InteractiveDialog} from '../ui/Std510InteractiveDialog'

const saveFile = vi.hoisted(() => vi.fn<(file: {blob: Blob; fileName: string}) => Promise<void>>())
vi.mock('../hooks/useStd500ExportFolder', () => ({
    useStd500ExportFolder: () => ({save: saveFile}),
}))
vi.mock('../hooks/useStdUsbDiscovery', () => ({waitForStdUsbDiscovery: async () => {}}))
vi.mock('@/features/equipment-tree/api/equipment-repository', () => ({
    equipmentRepository: {
        getUnits: async () => [
            {
                id: 'unit:102',
                sourceId: '102',
                unitId: 'REPAIRED',
                name: 'Исправленный агрегат',
                kind: 'unit',
                parentId: null,
                order: 0,
            },
        ],
    },
}))
const enabled = process.env.STD510_SYNTHETIC_INTEGRATION === '1'
let child: ChildProcessWithoutNullStreams
let sequence = 0
const pending = new Map<
    number,
    {resolve: (value: unknown) => void; reject: (error: Error) => void}
>()
let snapshot = ''
const hubUid = '00000000-0000-0000-0000-000000000001'
const identity = 'a'.repeat(64)
function request(action: string, data?: unknown): Promise<unknown> {
    const id = ++sequence
    return new Promise((resolve, reject) => {
        pending.set(id, {resolve, reject})
        child.stdin.write(JSON.stringify({id, action, data}) + '\n')
    })
}
function Harness() {
    const reception = useStd510InteractiveReception(true)
    return (
        <>
            <Button onClick={reception.open}>Приём</Button>
            <Button
                disabled={!reception.canView || reception.busy}
                onClick={() => reception.showRecords()}
            >
                Просмотр
            </Button>
            <Std510InteractiveDialog reception={reception} />
        </>
    )
}
beforeAll(async () => {
    if (!enabled) return
    const helper = resolve('src/pages/data-import/Tests/fixtures/std510-synthetic-api.mjs')
    child = spawn(process.execPath, [helper], {env: process.env, stdio: 'pipe'})
    child.stderr.on('data', (data) => process.stderr.write(data))
    await new Promise<void>((resolve, reject) => {
        child.once('error', reject)
        child.once('exit', (code) => {
            if (!snapshot) reject(Error(`Test API exited: ${code}`))
        })
        createInterface({input: child.stdout}).on('line', (line) => {
            const message = JSON.parse(line) as {
                ready?: boolean
                snapshot?: string
                id?: number
                result?: unknown
                error?: string
            }
            if (message.ready && message.snapshot) {
                snapshot = message.snapshot
                resolve()
                return
            }
            if (message.id !== undefined) {
                const waiter = pending.get(message.id)
                pending.delete(message.id)
                if (message.error) waiter?.reject(Error(message.error))
                else waiter?.resolve(message.result)
            }
        })
    })
}, 30000)
afterAll(async () => {
    vi.restoreAllMocks()
    if (child && !child.killed && child.exitCode === null) await request('shutdown')
}, 30000)

test.skipIf(!enabled)(
    'синтетический снимок: интерфейс, API и изолированный архив обновляют архив после подтверждения и сохраняют исправление и пропуски',
    async () => {
        const fileBytes = Buffer.from('STD510 sample')
        const calls: {method: string; data?: unknown}[] = []
        let progress: {revision: number; status: string; databaseWrite: boolean} | undefined
        vi.spyOn(diezApi, 'request').mockImplementation(async (command, parse) => {
            calls.push(command)
            if (command.method === apiMethods.std510ModelUsbDiscoveryRequest)
                return parse({
                    deviceType: 'STD510',
                    deviceModelId: 22,
                    deviceModel: 'STD-510',
                    connectionStatus: 'CONNECTED',
                    usbConnected: true,
                    usbExchangeReady: true,
                    modelVerifiedByOpcode0: true,
                    usbDevicePath: null,
                    exchangeAddress: null,
                    hubUid,
                    failureCode: null,
                    deviceWritePerformed: false,
                    databaseWritePerformed: false,
                })
            if (command.method === apiMethods.portableDeviceAcquisitionRequest) {
                const body = command.data as {
                    deviceRequest: {mode: string; includeSignal?: boolean}
                }
                const deviceReport =
                    body.deviceRequest.mode === 'physical-measurement-std-page-v1'
                        ? {
                              snapshotSha256: snapshot,
                              fileName: 'sample.std',
                              byteCount: fileBytes.length,
                              pageCount: 1,
                              pageIndex: 0,
                              contentBase64: fileBytes.toString('base64'),
                              contentSha256: createHash('sha256').update(fileBytes).digest('hex'),
                          }
                        : body.deviceRequest.mode === 'route-inventory-readonly-v1'
                          ? {
                                success: true,
                                routes: [
                                    {
                                        slot: 0,
                                        used: true,
                                        name: 'Маршрут A',
                                        measuredPoints: 1,
                                        routeIdentitySha256: identity,
                                    },
                                ],
                                unroutedPointCount: 1,
                                unroutedIdentitySha256: identity,
                            }
                          : {
                                success: true,
                                readOnly: true,
                                persistencePerformed: false,
                                snapshotSha256: snapshot,
                                includeSignal: body.deviceRequest.includeSignal,
                            }
                return parse({
                    isSuccess: true,
                    deviceType: 'STD510',
                    blockReasons: [],
                    deviceReport,
                })
            }
            if (command.method === apiMethods.portableModelSourceLegacyUnpackRequest) {
                const response = await request('legacy', command.data)
                progress = response as typeof progress
                return parse(response)
            }
            throw Error(`Unexpected method ${command.method}`)
        })
        const client = new QueryClient({
            defaultOptions: {queries: {retry: false}, mutations: {retry: false}},
        })
        render(
            <QueryClientProvider client={client}>
                <Harness />
            </QueryClientProvider>,
        )
        await userEvent.click(screen.getByRole('button', {name: 'Приём'}))
        const dialog = within(await screen.findByRole('dialog', {name: 'Маршруты'}))
        await userEvent.click(dialog.getByRole('checkbox', {name: /Маршрут A/}))
        await userEvent.click(dialog.getByRole('checkbox', {name: /ВНЕ МАРШРУТА/}))
        await userEvent.click(dialog.getByRole('button', {name: 'Принять'}))
        const unpack = within(
            await screen.findByRole('dialog', {name: 'Распаковка'}, {timeout: 10000}),
        )
        expect(unpack.queryByRole('table')).not.toBeInTheDocument()
        await userEvent.click(unpack.getByRole('button', {name: 'Редактор'}))
        await userEvent.click(await screen.findByRole('button', {name: 'Агрегат'}))
        await userEvent.click(await screen.findByRole('option', {name: /Исправленный агрегат/}))
        const point = screen.getByRole('spinbutton', {name: 'Опора'})
        await userEvent.clear(point)
        await userEvent.type(point, '999')
        await userEvent.click(screen.getByRole('button', {name: 'OK'}))
        await waitFor(() => expect(progress?.revision).toBe(2), {timeout: 10000})
        expect(progress).toMatchObject({status: 'AWAITING_RECORD', databaseWrite: false})
        expect(await screen.findByText(/Опора недоступна/)).toBeVisible()
        expect(screen.getByRole('button', {name: 'Распаковать'})).toBeDisabled()
        expect(await request('hasPriorArchive')).toBe(true)

        await userEvent.click(screen.getByRole('button', {name: 'Редактор'}))
        await userEvent.click(await screen.findByRole('button', {name: 'Агрегат'}))
        await userEvent.click(await screen.findByRole('option', {name: /Исправленный агрегат/}))
        const correctedPoint = screen.getByRole('spinbutton', {name: 'Опора'})
        await userEvent.clear(correctedPoint)
        await userEvent.type(correctedPoint, '7')
        await userEvent.click(screen.getByRole('combobox', {name: 'Направление измерения'}))
        await userEvent.click(screen.getByRole('option', {name: 'Осевое'}))
        await userEvent.click(screen.getByRole('button', {name: 'OK'}))
        await waitFor(() => expect(progress?.revision).toBe(3), {timeout: 10000})
        expect(progress?.status).toBe('AWAITING_REPLACEMENT')
        expect(await request('hasPriorArchive')).toBe(true)
        await userEvent.click(await screen.findByRole('button', {name: 'Да'}))
        await waitFor(() => expect(progress?.revision).toBe(4), {timeout: 10000})
        for (let revision = 5; revision <= 8; revision++) {
            const skip = await screen.findByRole('button', {name: 'Запись'})
            await waitFor(() => expect(skip).toBeEnabled())
            await userEvent.click(skip)
            await waitFor(() => expect(progress?.revision).toBe(revision), {timeout: 10000})
        }
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), {
            timeout: 10000,
        })
        expect(progress?.status).toBe('COMPLETED')
        expect(await request('hasPriorArchive')).toBe(false)
        await userEvent.click(screen.getByRole('button', {name: 'Просмотр'}))
        const names = within(await screen.findByRole('list', {name: 'Имена записей'}))
        const details = within(screen.getByRole('region', {name: 'Запись'}))
        const records = names.getAllByRole('button')
        expect(records).toHaveLength(10)
        const results: string[] = []
        let envelopeSignals = 0
        for (const record of records) {
            await userEvent.click(record)
            if (
                details.queryByText('СИГНАЛ') &&
                details.queryByText('Огибающая') &&
                details.queryByText('Ускорение (м/с²)') &&
                details.queryAllByText('1000 Гц').length
            )
                envelopeSignals++
            results.push(details.getByText(/^(Сохранена|Пропущена)$/).textContent ?? '')
        }
        expect(envelopeSignals).toBe(2)
        expect(results.filter((result) => result === 'Сохранена')).toHaveLength(6)
        expect(results.filter((result) => result === 'Пропущена')).toHaveLength(4)
        const audit = (await request('audit')) as {
            before: number
            after: number
            replayStatus: string
            archive: {
                pointNo: number
                direction: number
                sourcePointNo: number
                sourceUnitId: string | null
                sourceKey: string
                payloadSha256: string
            }[]
            original: {
                pointNo: number
                sourceAggregate: string | null
                directionCode: number
                sourceKey: string
                payloadSha256: string
            }
        }
        expect([audit.before, audit.after, audit.replayStatus]).toEqual([6, 6, 'COMPLETED'])
        expect(audit.archive).toHaveLength(1)
        expect(audit.archive[0]).toMatchObject({
            pointNo: 7,
            direction: 4,
            sourcePointNo: audit.original.pointNo,
            sourceUnitId: audit.original.sourceAggregate,
            sourceKey: audit.original.sourceKey,
            payloadSha256: audit.original.payloadSha256,
        })
        const acquisition = calls.filter(
            (item) => item.method === apiMethods.portableDeviceAcquisitionRequest,
        )
        expect(acquisition).toHaveLength(3)
        expect(acquisition[0]?.data).toMatchObject({
            deviceRequest: {mode: 'route-inventory-readonly-v1'},
        })
        expect(acquisition[1]?.data).toMatchObject({
            deviceRequest: {
                mode: 'physical-measurement-snapshot-readonly-v1',
                selectedRoutes: [{nativeRouteNumber: 0, expectedRouteIdentitySha256: identity}],
                includeUnrouted: true,
                expectedUnroutedIdentitySha256: identity,
                includeSignal: true,
            },
        })
        expect(acquisition[2]?.data).toEqual({
            deviceType: 'STD510',
            hubUid,
            persist: false,
            deviceRequest: {
                mode: 'physical-measurement-std-page-v1',
                snapshotSha256: snapshot,
                pageIndex: 0,
            },
        })
        expect(saveFile).toHaveBeenCalledTimes(1)
        const [file] = saveFile.mock.calls[0]!
        expect(file.fileName).toBe('sample.std')
        expect(Buffer.from(await file.blob.arrayBuffer())).toEqual(fileBytes)
    },
    60000,
)
