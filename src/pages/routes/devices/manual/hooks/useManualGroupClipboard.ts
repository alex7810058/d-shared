import {skipToken, useQuery, useQueryClient} from '@tanstack/react-query'

import {useSessionStore} from '@/entities/session'
import {queryKeys} from '@/shared/api'

import type {JsonObject} from '../../../model/types'
import type {RouteGroup} from '../../../utils/route-tree-actions'
import type {RouteFunctionDeviceCode} from '../api/route-function-editor-repository'
import {canPasteManualGroup} from '../utils/manual-group-paste'

type GroupKind = RouteGroup['kind']
type ClipboardSlots = Partial<Record<GroupKind, JsonObject[]>>
type Clipboard = {session: symbol; slots: ClipboardSlots}
const groupKinds = ['fulcrum', 'direction'] as const

/** Хранит независимые снимки опоры и направления открытого агрегата и прибора. */
export function useManualGroupClipboard(uid: number, device: RouteFunctionDeviceCode | null) {
    const client = useQueryClient()
    const session = useSessionStore((state) => state.sessionId)
    const key = queryKeys.routesEditor.measureGroupClipboard(uid, device)
    const {data} = useQuery<Clipboard>({queryKey: key, queryFn: skipToken, gcTime: Infinity})
    const slots = session && data?.session === session ? data.slots : undefined

    return {
        kinds: groupKinds.filter((kind) => {
            const rows = slots?.[kind]
            return device !== null && !!rows?.length && canPasteManualGroup(rows, device, true)
        }),
        read(kind: GroupKind) {
            return structuredClone(slots?.[kind] ?? [])
        },
        copy(kind: GroupKind, rows: JsonObject[]) {
            if (!session || useSessionStore.getState().sessionId !== session) return
            client.setQueryData<Clipboard>(key, (previous) => ({
                session,
                slots: {
                    ...(previous?.session === session ? previous.slots : undefined),
                    [kind]: structuredClone(rows),
                },
            }))
        },
    }
}
