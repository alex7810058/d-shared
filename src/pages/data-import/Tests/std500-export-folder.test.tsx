import {act, renderHook} from '@testing-library/react'
import {expect, test, vi} from 'vitest'

import {useStd500ExportFolder} from '../hooks/useStd500ExportFolder'

test('для СТД-510 использует отдельный выбор папки и сохранение', async () => {
    type Desktop = NonNullable<Window['desktop']>
    const pick = vi
        .fn<NonNullable<Desktop['pickStd510ExportFolder']>>()
        .mockResolvedValue({id: '510', path: '/folder510'})
    const save = vi.fn<NonNullable<Desktop['saveStd510ExportFile']>>().mockResolvedValue(undefined)
    Object.defineProperty(window, 'desktop', {
        configurable: true,
        value: {pickStd510ExportFolder: pick, saveStd510ExportFile: save},
    })
    try {
        const {result} = renderHook(() => useStd500ExportFolder('STD510'))
        await act(async () => result.current.pick())
        await act(async () => result.current.save({fileName: 'test.std', blob: new Blob(['ok'])}))
        expect(save).toHaveBeenCalledWith(
            expect.objectContaining({folderId: '510', fileName: 'test.std'}),
        )
    } finally {
        delete window.desktop
    }
})

test('блокирует приём до восстановления папки Electron и использует восстановленный путь', async () => {
    type Desktop = NonNullable<Window['desktop']>
    const selection = {id: 'restored', path: '/tmp/std500'}
    let finish: (folder: typeof selection) => void = () => {}
    const pending = new Promise<typeof selection>((resolve) => {
        finish = resolve
    })
    const save = vi.fn<NonNullable<Desktop['saveStd500ExportFile']>>().mockResolvedValue(undefined)
    const pick = vi.fn<NonNullable<Desktop['pickStd500ExportFolder']>>().mockResolvedValue(null)
    vi.stubGlobal('desktop', {
        getStd500ExportFolder: () => pending,
        pickStd500ExportFolder: pick,
        saveStd500ExportFile: save,
    })
    try {
        const {result} = renderHook(() => useStd500ExportFolder())
        expect(result.current.picking).toBe(true)
        await act(async () => result.current.pick())
        expect(pick).not.toHaveBeenCalled()
        await act(async () => finish(selection))
        expect(result.current.picking).toBe(false)
        expect(result.current.name).toBe(selection.path)
        const bytes = new ArrayBuffer(3)
        const blob = Object.assign(new Blob(), {arrayBuffer: async () => bytes})
        await result.current.save({blob, fileName: 'result.std'})
        expect(save).toHaveBeenCalledWith({folderId: selection.id, fileName: 'result.std', bytes})
    } finally {
        vi.unstubAllGlobals()
    }
})

function mockBrowserFolder(files: Map<string, Blob>) {
    const getFileHandle = async (name: string, options?: FileSystemGetFileOptions) => {
        if (!options?.create && !files.has(name)) throw new DOMException('', 'NotFoundError')
        return {
            createWritable: async () => ({
                write: async (blob: Blob) => void files.set(name, blob),
                close: async () => {},
            }),
        }
    }
    const directory = {name: 'Приём', getFileHandle}
    const picker = vi
        .fn<(options: {mode: 'readwrite'}) => Promise<typeof directory>>()
        .mockResolvedValue(directory)
    vi.stubGlobal('showDirectoryPicker', picker)
    return picker
}

test('сохраняет новый файл СТД-500 в браузере под свободным именем', async () => {
    const previous = new Blob(['предыдущий приём'])
    const current = new Blob(['текущий приём'])
    const files = new Map([['СТД-500.std', previous]])
    const picker = mockBrowserFolder(files)
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click')
    try {
        const {result} = renderHook(() => useStd500ExportFolder())
        await act(async () => result.current.pick())
        expect(result.current.name).toBe('Приём')
        expect(picker).toHaveBeenCalledWith({mode: 'readwrite'})
        await result.current.save({blob: current, fileName: 'СТД-500.std'})

        expect(files.get('СТД-500.std')).toBe(previous)
        expect(files.get('СТД-500 (2).std')).toBe(current)
        expect(download).not.toHaveBeenCalled()
    } finally {
        download.mockRestore()
        vi.unstubAllGlobals()
    }
})

test('параллельные сохранения СТД-500 из вкладок браузера занимают разные имена', async () => {
    const firstFile = new Blob(['первый приём'])
    const secondFile = new Blob(['второй приём'])
    const files = new Map<string, Blob>()
    mockBrowserFolder(files)
    const queues = new Map<string, Promise<void>>()
    const locks = {
        request(name: string, callback: () => Promise<void>) {
            const next = (queues.get(name) ?? Promise.resolve()).then(callback)
            queues.set(name, next)
            return next
        },
    }
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), {locks}))
    try {
        const first = renderHook(() => useStd500ExportFolder()).result
        const second = renderHook(() => useStd500ExportFolder()).result
        await act(async () => {
            await first.current.pick()
            await second.current.pick()
        })
        await Promise.all([
            first.current.save({blob: firstFile, fileName: 'СТД-500.std'}),
            second.current.save({blob: secondFile, fileName: 'СТД-500.std'}),
        ])

        expect(files.get('СТД-500.std')).toBe(firstFile)
        expect(files.get('СТД-500 (2).std')).toBe(secondFile)
    } finally {
        vi.unstubAllGlobals()
    }
})
