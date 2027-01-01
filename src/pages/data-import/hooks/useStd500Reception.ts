import {useStd500Snapshot} from './useStd500Snapshot'
import {useStd500StagedReception} from './useStd500StagedReception'

/** Выбирает режим приёма СТД-500 и заменяет предыдущий результат только после нового приёма. */
export function useStd500Reception(
    enabled: boolean,
    stagedSupported: boolean,
    interactiveSupported: boolean,
) {
    const snapshot = useStd500Snapshot(enabled)
    const staged = useStd500StagedReception(enabled, stagedSupported, interactiveSupported)

    return {
        snapshot,
        staged,
        fileName: staged.fileName,
        loadFile: (file: File) => staged.loadFile(file, snapshot.clear),
        busy: snapshot.busy || staged.exportFolder.picking,
        canReceive:
            (!staged.requested || staged.supported) &&
            (!staged.interactive || staged.interactiveSupported),
        receive: () =>
            staged.requested
                ? staged.receive(snapshot.includeSignal, snapshot.clear)
                : snapshot.receive(staged.clear),
        openView: staged.canView
            ? staged.openView
            : snapshot.report
              ? snapshot.openReport
              : undefined,
        openUnpack: staged.canUnpack ? staged.openUnpack : undefined,
    }
}
