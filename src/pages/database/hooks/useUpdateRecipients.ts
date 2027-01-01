import {useQuery} from '@tanstack/react-query'
import {useState} from 'react'
import {useForm, useWatch} from 'react-hook-form'
import {z} from 'zod'

import {useSessionStore} from '@/entities/session'
import {getUnitList, queryKeys} from '@/shared/api'

import {
    groupScopeSchema,
    type GroupScope,
    type GroupTargetRequest,
} from '../model/group-etalon-update'
import {readExchangeProfile, saveExchangeProfile} from '../utils/exchange-profile'
import type {useGroupEtalonUpdate} from './useGroupEtalonUpdate'

type Fields = {
    scope: 'one' | GroupScope
    enterpriseLevel: string
    roomLevel: string
    enterprise: string
    room: string
    unit: string
}
const unitSchema = z.object({
    id: z.int().positive(),
    unitid: z.string(),
    name: z.string(),
    placement_id: z.int().nullable(),
    deleted_at: z.string().nullish(),
})

/** Для одного получателя используется выбор по ID и названию, для группы отбор выполняет API. */
export function useUpdateRecipients(
    catalog: ReturnType<typeof useGroupEtalonUpdate>['placements'],
    onChange: () => void,
) {
    const userId = useSessionStore((state) => state.user?.id)
    const [profile] = useState(() => readExchangeProfile(userId))
    const form = useForm<Fields>({
        defaultValues: {
            scope: 'one',
            enterpriseLevel: profile.enterpriseLevel ?? '',
            roomLevel: profile.roomLevel ?? '',
            enterprise: profile.enterprise ?? '',
            room: profile.room ?? '',
            unit: profile.unit ?? '',
        },
    })
    const [scope, enterpriseLevel, roomLevel, enterprise, room, unit] = useWatch({
        control: form.control,
        name: ['scope', 'enterpriseLevel', 'roomLevel', 'enterprise', 'room', 'unit'],
    })
    const levels = catalog.data?.levels ?? []
    const placements = catalog.data?.placements ?? []
    const enterpriseLevelId = Number(enterpriseLevel)
    const roomLevelId = Number(roomLevel)
    const levelsValid =
        enterpriseLevelId !== roomLevelId &&
        [enterpriseLevelId, roomLevelId].every((id) => levels.some((level) => level.id === id))
    const enterprises = placements.filter((row) => row.level === enterpriseLevelId)
    const plant = enterprises.find((row) => row.id === Number(enterprise))
    const rooms = placements.filter(
        (row) => row.level === roomLevelId && row.parent_id === plant?.id,
    )
    const house = rooms.find((row) => row.id === Number(room))
    const units = useQuery({
        queryKey: queryKeys.database.etalonUpdateUnits,
        queryFn: async () => z.array(unitSchema).parse(await getUnitList()),
        enabled: scope === 'one' && !!house && levelsValid,
        retry: false,
        refetchOnMount: 'always',
    })
    const candidates =
        units.data?.filter((item) => item.deleted_at == null && item.placement_id === house?.id) ??
        []
    const target =
        scope === 'one' && levelsValid && house && !units.isError && !units.isFetching
            ? candidates.find((item) => item.id === Number(unit))
            : undefined
    const scopePlacementId = scope === 'room' ? house?.id : plant?.id
    const group: Omit<GroupTargetRequest, 'etalonId' | 'expectedRevision'> | undefined =
        scope === 'one' || !levelsValid || (scope !== 'all-enterprises' && !scopePlacementId)
            ? undefined
            : {
                  scope,
                  placementLevelBinding: {enterpriseLevelId, roomLevelId},
                  ...(scope === 'all-enterprises' ? {} : {scopePlacementId}),
              }
    function select(key: keyof Fields, value: string) {
        if (key === 'scope')
            form.setValue('scope', value === 'one' ? value : groupScopeSchema.parse(value))
        else form.setValue(key, value)
        if (key === 'enterpriseLevel') form.setValue('enterprise', '')
        if (key === 'enterpriseLevel' || key === 'enterprise' || key === 'roomLevel')
            form.setValue('room', '')
        if (key !== 'scope' && key !== 'unit') form.setValue('unit', '')
        onChange()
    }
    const remember = () =>
        saveExchangeProfile(userId, {enterpriseLevel, roomLevel, enterprise, room, unit})
    return {
        scope,
        enterpriseLevel,
        roomLevel,
        enterprise,
        room,
        unit,
        select,
        remember,
        levels,
        levelsValid,
        enterprises,
        rooms,
        candidates,
        units,
        target,
        group,
    }
}
