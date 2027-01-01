import {useEffect, useState} from 'react'
import {toast} from 'sonner'

type StdFile = {blob: Blob; fileName: string}
type ExportFolder = {name: string; save: (file: StdFile) => Promise<void>}
type ExportDevice = 'Std500' | 'Std510' | 'Std3300'
type DirectoryPicker = (options: {mode: 'readwrite'}) => Promise<FileSystemDirectoryHandle>

function desktopFolder(
    folder: {id: string; path: string},
    saveFile: NonNullable<NonNullable<Window['desktop']>['saveStd500ExportFile']>,
): ExportFolder {
    return {
        name: folder.path,
        async save({blob, fileName}) {
            await saveFile({folderId: folder.id, fileName, bytes: await blob.arrayBuffer()})
        },
    }
}

async function createBrowserFile(directory: FileSystemDirectoryHandle, fileName: string) {
    const base = fileName.slice(0, -4)
    const extension = fileName.slice(-4)
    let name = fileName
    for (let number = 2; ; number++) {
        try {
            await directory.getFileHandle(name)
        } catch (error) {
            if (!(error instanceof DOMException)) throw error
            if (error.name === 'NotFoundError') return directory.getFileHandle(name, {create: true})
            if (error.name !== 'TypeMismatchError') throw error
        }
        name = `${base} (${number})${extension}`
    }
}

async function writeBrowserFile(directory: FileSystemDirectoryHandle, {blob, fileName}: StdFile) {
    const file = await createBrowserFile(directory, fileName)
    const stream = await file.createWritable()
    try {
        await stream.write(blob)
        await stream.close()
    } catch (error) {
        await stream.abort().catch(() => undefined)
        throw error
    }
}

function chooseFolder(device: ExportDevice) {
    const desktop = window.desktop
    if (desktop) {
        const pick = desktop[`pick${device}ExportFolder`]
        const save = desktop[`save${device}ExportFile`]
        if (!pick || !save) return null

        return async (): Promise<ExportFolder | null> => {
            const folder = await pick()
            if (!folder) return null

            return desktopFolder(folder, save)
        }
    }

    const browser = window as Window & {showDirectoryPicker?: DirectoryPicker}
    if (typeof browser.showDirectoryPicker !== 'function') return null
    const openDirectory = browser.showDirectoryPicker.bind(browser)

    return async (): Promise<ExportFolder> => {
        const directory = await openDirectory({mode: 'readwrite'})
        return {
            name: directory.name,
            save(file) {
                const write = () => writeBrowserFile(directory, file)
                if (typeof navigator.locks?.request === 'function') {
                    return navigator.locks.request('diezre-std500-export', write)
                }
                return write()
            },
        }
    }
}

function download({blob, fileName}: StdFile) {
    const url = URL.createObjectURL(blob)
    const revoke = URL.revokeObjectURL.bind(URL)
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    document.body.append(link)
    try {
        link.click()
    } finally {
        link.remove()
        setTimeout(() => revoke(url), 1000)
    }
}

/** Запоминает папку для прибора и сохраняет в неё принятый файл. */
export function useStd500ExportFolder(model: 'STD500' | 'STD510' | 'STD3300' = 'STD500') {
    const device = ({STD500: 'Std500', STD510: 'Std510', STD3300: 'Std3300'} as const)[model]
    const [folder, setFolder] = useState<ExportFolder | null>(null)
    const [picking, setPicking] = useState(false)
    const [restoring, setRestoring] = useState(
        () =>
            !!window.desktop?.[`get${device}ExportFolder`] &&
            !!window.desktop?.[`save${device}ExportFile`],
    )
    const openPicker = chooseFolder(device)

    useEffect(() => {
        const desktop = window.desktop
        const get = desktop?.[`get${device}ExportFolder`]
        const save = desktop?.[`save${device}ExportFile`]
        if (!get || !save) return
        let cancelled = false
        void get()
            .then((saved) => {
                if (saved && !cancelled)
                    setFolder((current) => current ?? desktopFolder(saved, save))
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setRestoring(false)
            })
        return () => {
            cancelled = true
        }
    }, [device])

    async function pick() {
        if (!openPicker || picking || restoring) return
        setPicking(true)
        try {
            const selection = await openPicker()
            if (selection) setFolder(selection)
        } catch (error) {
            if (error instanceof DOMException && error.name === 'AbortError') return
            toast.error('Не удалось выбрать папку', {
                description: error instanceof Error ? error.message : undefined,
            })
        } finally {
            setPicking(false)
        }
    }

    async function save(file: StdFile) {
        if (folder) await folder.save(file)
        else download(file)
    }

    return {available: !!openPicker, picking: picking || restoring, name: folder?.name, pick, save}
}
