import {render, screen} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {useState} from 'react'
import {createMemoryRouter, Link, RouterProvider} from 'react-router'
import {expect, test} from 'vitest'

import {useRouteNavigation, useRouteProtection, type RouteNavigation} from './useRouteProtection'

function Operation({navigation, pending}: {navigation: RouteNavigation; pending: boolean}) {
    useRouteProtection(navigation, pending, false, pending)
    return null
}

function Editor() {
    const navigation = useRouteNavigation()
    const [anotherOperation, setAnotherOperation] = useState(true)
    return (
        <>
            <Operation navigation={navigation} pending />
            {anotherOperation && <Operation navigation={navigation} pending={false} />}
            <button onClick={() => setAnotherOperation(false)}>Закрыть соседнюю операцию</button>
            <Link to="?route=1&function=12">Открыть другую функцию</Link>
            {navigation.blocker.state === 'blocked' && <p>Переход заблокирован</p>}
        </>
    )
}

test.each([false, true])(
    'защищает черновик функции при наличии соседней операции или после её закрытия (%s)',
    async (closeAnotherOperation) => {
        const user = userEvent.setup()
        const router = createMemoryRouter([{path: '/routes', element: <Editor />}], {
            initialEntries: ['/routes?route=1&function=11'],
        })
        render(<RouterProvider router={router} />)
        if (closeAnotherOperation) {
            await user.click(screen.getByRole('button', {name: 'Закрыть соседнюю операцию'}))
        }

        await user.click(screen.getByRole('link', {name: 'Открыть другую функцию'}))

        expect(router.state.location.search).toBe('?route=1&function=11')
        expect(screen.getByText('Переход заблокирован')).toBeInTheDocument()
    },
)
