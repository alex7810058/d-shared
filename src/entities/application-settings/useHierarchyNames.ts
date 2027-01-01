import {useSessionStore} from '@/entities/session'

import {useApplicationSettings} from './settings'

/** Возвращает подписи уровней для текущего оператора без изменения имён самих объектов. */
export function useHierarchyNames() {
    const userId = useSessionStore((state) => state.user?.id)
    return useApplicationSettings(userId, (profile) => profile.hierarchy)
}
