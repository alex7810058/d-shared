import {afterEach, beforeEach, expect, it, vi} from 'vitest'

import {defaultHierarchy, saveApplicationSettings} from '@/entities/application-settings'
import {useSessionStore} from '@/entities/session'
import {apiIfaces, apiMethods, diezApi, natsClient} from '@/shared/api'

import {getProtocolFile, getProtocolPdf} from './protocol-api'

beforeEach(() => vi.restoreAllMocks())
afterEach(() => vi.unstubAllGlobals())

function mockReport(
    reportId: number,
    ackId: number,
    fileId: number,
    fileRun = '46',
    format: 'pdf' | 'docx' | 'odt' = 'pdf',
    resultFormat = format,
    repairOrder = false,
) {
    vi.stubGlobal('crypto', {getRandomValues: crypto.getRandomValues.bind(crypto)})
    const unsubscribe = vi.fn<() => void>()
    const flush = vi.fn<() => void>()
    let publish: (data: unknown) => void = () => {
        throw new Error('Подписка ещё не создана')
    }
    const subscribe = vi.fn<
        (
            subject: string,
            options: {callback: (error: null, message: {json: () => unknown}) => void},
        ) => {unsubscribe: () => void}
    >((_subject, options) => {
        publish = (data) => options.callback(null, {json: () => data})
        return {unsubscribe}
    })
    vi.spyOn(natsClient, 'getConnection').mockResolvedValue({
        subscribe,
        flush,
    } as unknown as Awaited<ReturnType<typeof natsClient.getConnection>>)
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        expect(flush).toHaveBeenCalledOnce()
        expect(args).toMatchObject({
            iface: apiIfaces.report,
            method: apiMethods.prepareReport,
            data: {
                diagnosisRunId: '46',
                hierarchy: defaultHierarchy,
                reportId,
                outFormat: format,
            },
        })
        const topic = subscribe.mock.calls[0]?.[0]
        expect(args.data).toHaveProperty('topic', topic)
        const file = resultFormat === 'pdf' ? '%PDF-1.5' : 'PK\x03\x04demo'
        publish({
            Success: true,
            Data: {
                diagnosisRunId: fileRun,
                reportId: fileId,
                format: resultFormat,
                mimeType: {
                    pdf: 'application/pdf',
                    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    odt: 'application/vnd.oasis.opendocument.text',
                }[resultFormat],
                fileName: 'DiagReport-46.' + resultFormat,
                byteLength: file.length,
                dataBase64: btoa(file),
            },
        })
        return parse({
            accepted: true,
            repairOrder,
            diagnosisRunId: '46',
            reportId: ackId,
            outFormat: format,
            topic,
        })
    })

    return {request, unsubscribe}
}

it('запрашивает наряд по снимку работ и отклоняет обычный протокол старого сервера', async () => {
    const order = {uid: 12, expected: [{code: '1.2', name: 'Осмотр'}]}
    const signal = new AbortController().signal
    mockReport(3, 3, 3)
    await expect(getProtocolPdf(46, 3, signal, undefined, order)).rejects.toThrow(/не поддерживает/)
    const {request} = mockReport(3, 3, 3, '46', 'pdf', 'pdf', true)
    await getProtocolPdf(46, 3, signal, undefined, order)
    expect(request.mock.calls[0]?.[0].data).toMatchObject({
        repairOrder: {...order, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone},
    })
})

it.each(['docx', 'odt'] as const)(
    'сохраняет %s по выбранному диагнозу и шаблону',
    async (format) => {
        const {unsubscribe} = mockReport(3, 3, 3, '46', format)
        const result = await getProtocolFile(46, 3, new AbortController().signal, undefined, format)
        expect(result.name).toBe('DiagReport-46.' + format)
        expect(result.blob.type).toBe(
            format === 'docx'
                ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                : 'application/vnd.oasis.opendocument.text',
        )
        expect(unsubscribe).toHaveBeenCalledOnce()
    },
)

it('отклоняет ответ другого формата', async () => {
    mockReport(3, 3, 3, '46', 'docx', 'odt')
    await expect(
        getProtocolFile(46, 3, new AbortController().signal, undefined, 'docx'),
    ).rejects.toThrow('другого формата')
})

it.each([1, 2, 3])('получает PDF по профилю %i до подтверждения', async (reportId) => {
    const {request, unsubscribe} = mockReport(reportId, reportId, reportId)
    const pdf = await getProtocolFile(46, reportId, new AbortController().signal)
    expect(request).toHaveBeenCalledOnce()
    expect(request.mock.calls[0]?.[0].data).toMatchObject({
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    })
    expect(pdf.name).toBe('DiagReport-46.pdf')
    expect(pdf.blob).toMatchObject({type: 'application/pdf', size: 8})
    expect(unsubscribe).toHaveBeenCalledOnce()
})

it.each([
    [1, 3, '46', 'Подтверждение относится к другому протоколу'],
    [3, 1, '46', 'Получен протокол по другому шаблону'],
    [3, 3, '47', 'Получен протокол другого диагноза'],
] as const)('отклоняет чужой ответ: %s, %s, %s', async (ackId, fileId, run, error) => {
    const {unsubscribe} = mockReport(3, ackId, fileId, run)
    await expect(getProtocolFile(46, 3, new AbortController().signal)).rejects.toThrow(error)
    expect(unsubscribe).toHaveBeenCalledOnce()
})

it('передаёт в протокол реквизиты текущего оператора без изменения ID диагноза', async () => {
    const user = {id: 812, login: 'test', name: 'Оператор'}
    const previous = useSessionStore.getState().user
    const request = vi.spyOn(diezApi, 'request').mockRejectedValue(new Error('Остановлено'))
    vi.spyOn(natsClient, 'getConnection').mockResolvedValue({
        subscribe: () => ({unsubscribe: () => {}}),
        flush: async () => {},
    } as unknown as Awaited<ReturnType<typeof natsClient.getConnection>>)
    try {
        const reportDetails = {deviceSerialNum: '0012', userCertNum: '111', userName: 'Иванов'}
        const hierarchy = {plant: 'Завод', house: '', unit: 'Механизм', object: 'Объект'}
        saveApplicationSettings(user.id, {reportDetails, hierarchy})
        useSessionStore.setState({user})
        await expect(getProtocolFile(46, 1, new AbortController().signal)).rejects.toThrow(
            'Остановлено',
        )
        expect(request.mock.calls[0]?.[0].data).toMatchObject({
            diagnosisRunId: '46',
            hierarchy,
        })
        expect(request.mock.calls[0]?.[0].data).toHaveProperty('details', {userName: 'Иванов'})
    } finally {
        useSessionStore.setState({user: previous})
        saveApplicationSettings(user.id, {reportDetails: undefined, hierarchy: defaultHierarchy})
    }
})

it('снимает подписку, когда сервер отклоняет формирование', async () => {
    const unsubscribe = vi.fn<() => void>()
    vi.spyOn(natsClient, 'getConnection').mockResolvedValue({
        subscribe: () => ({unsubscribe}),
        flush: async () => {},
    } as unknown as Awaited<ReturnType<typeof natsClient.getConnection>>)
    vi.spyOn(diezApi, 'request').mockRejectedValue(new Error('Доступ запрещён'))

    await expect(getProtocolFile(46, 1, new AbortController().signal)).rejects.toThrow(
        'Доступ запрещён',
    )
    expect(unsubscribe).toHaveBeenCalledOnce()
})

it('получает PDF черновика без присвоения идентификатора существующего шаблона', async () => {
    const {request} = mockReport(0, 0, 0)
    const draft = {
        name: 'Мой шаблон',
        minPrb: 'большая',
        minStrength: 3,
        blocks: {scheme: false, vibration: true, recommendations: true, forecast: false},
    } as const
    const pdf = await getProtocolFile(46, 0, new AbortController().signal, draft)
    expect(request.mock.calls[0]?.[0].data).toMatchObject({draft, reportId: 0})
    expect(pdf.blob.type).toBe('application/pdf')
})
