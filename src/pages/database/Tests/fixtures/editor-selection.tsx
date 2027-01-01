import {render} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {createMemoryRouter, RouterProvider} from 'react-router'
import {toast} from 'sonner'
import {onTestFinished, vi} from 'vitest'

import {AppProviders} from '@/app/providers'
import {routes} from '@/app/router'
import {useSessionStore} from '@/entities/session'
import {
    placementFixture,
    unitFixture,
} from '@/features/equipment-tree/api/Tests/__fixtures__/equipment'
import {apiIfaces, apiMethods, diezApi} from '@/shared/api'

import {editorCard} from './etalon-editor'

/** Открывает рабочую базу с обычной ссылкой или адресом из профиля. */
export function mount(path: string, restoring = false) {
    const router = createMemoryRouter(routes, {
        initialEntries: [
            {
                pathname: '/database',
                search: path.split('?')[1] ?? '',
                state: {restoringWorkspace: restoring},
            },
        ],
    })
    onTestFinished(() => router.dispose())
    const {unmount} = render(<RouterProvider router={router} />, {wrapper: AppProviders})
    return {router, unmount}
}

/** Подменяет транспорт для независимых машины и эталона с одинаковым числовым ключом. */
export function setup(standard: boolean, missing = false) {
    const card = editorCard()
    const unit = {...unitFixture, id: 20, placement_id: placementFixture.id}
    const other = {...unit, id: 21, unitid: 'ag21'}
    let removed = missing ? 20 : 0
    let archived = missing
    const errors = vi.spyOn(toast, 'error').mockReturnValue('error')
    const request = vi.spyOn(diezApi, 'request').mockImplementation(async (args, parse) => {
        if (args.iface === apiIfaces.unitPlacement) return parse([placementFixture])
        if (args.iface !== apiIfaces.unit) return parse([])
        if (args.method === apiMethods.listEtalons)
            return parse({
                contractVersion: 1,
                items: archived ? [] : [card],
                databaseWritePerformed: false,
            })
        if (args.method === apiMethods.getEtalon) {
            if (archived) throw Error('ETALON_NOT_FOUND: 20')
            return parse(card)
        }
        if (args.method === apiMethods.archiveEtalon) {
            archived = true
            return parse({...card, revision: 2, archived, databaseWritePerformed: true})
        }
        if (args.method === apiMethods.getList)
            return parse(
                [unit, other].filter(
                    (row) => row.id !== removed && (!args.where || args.where === 'id = ' + row.id),
                ),
            )
        if (args.method === apiMethods.update) {
            removed = (args.data as {id: number}).id
            return parse(args.data)
        }
        return parse([])
    })
    useSessionStore
        .getState()
        .setSession({user: {id: 1, login: 'test', name: 'Тест'}, token: 'test'})
    const path =
        '/database?node=unit:20&referenceNode=unit:standard:20&dbBlock=' +
        (standard ? 'b&tree=standards' : 'b1')
    const removeExternally = () => {
        if (standard) archived = true
        else removed = 20
    }
    return {...mount(path, missing), user: userEvent.setup(), request, errors, removeExternally}
}
