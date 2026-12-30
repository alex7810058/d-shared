export {}

declare global {
    interface Window {
        desktop?: {
            getNatsServer: () => Promise<unknown>
            getNatsAuth: () => Promise<unknown>
            setUnloadProtection?: (value: boolean) => void
            pickStd500ExportFolder?: () => Promise<{id: string; path: string} | null>
            saveRouteTaskFile?: (request: {
                fileName: string
                bytes: ArrayBuffer
            }) => Promise<boolean>
            pickStd3300ExportFolder?: () => Promise<{id: string; path: string} | null>
            getStd3300ExportFolder?: () => Promise<{id: string; path: string} | null>
            saveStd3300ExportFile?: (request: {
                folderId: string
                fileName: string
                bytes: ArrayBuffer
            }) => Promise<void>
            pickStd510ExportFolder?: () => Promise<{id: string; path: string} | null>
            getStd510ExportFolder?: () => Promise<{id: string; path: string} | null>
            saveStd510ExportFile?: (request: {
                folderId: string
                fileName: string
                bytes: ArrayBuffer
            }) => Promise<void>
            getStd500ExportFolder?: () => Promise<{id: string; path: string} | null>
            saveStd500ExportFile?: (request: {
                folderId: string
                fileName: string
                bytes: ArrayBuffer
            }) => Promise<void>
        }
    }
}
