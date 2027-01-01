import {render, screen, waitFor} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {useState} from 'react'
import {expect, test} from 'vitest'

import {Button} from '@/shared/ui/button'
import {Dialog, DialogContent, DialogDescription, DialogTitle} from '@/shared/ui/dialog'

import {DiagnosisParametersDialog} from './DiagnosisParametersDialog'

function Properties() {
    const [opened, setOpened] = useState(false)
    return (
        <>
            <Dialog open>
                <DialogContent>
                    <DialogTitle>Свойства опоры</DialogTitle>
                    <DialogDescription>Опора 2</DialogDescription>
                    <Button onClick={() => setOpened(true)}>Параметры…</Button>
                </DialogContent>
            </Dialog>
            {opened && (
                <DiagnosisParametersDialog
                    number={2}
                    parameters={[]}
                    incomplete={false}
                    close={() => setOpened(false)}
                />
            )}
        </>
    )
}

test('при выходе по Esc фокус возвращается к кнопке свойств опоры', async () => {
    const user = userEvent.setup()
    render(<Properties />)
    const button = screen.getByRole('button', {name: 'Параметры…'})
    await user.click(button)
    expect(await screen.findByRole('dialog', {name: 'Диагностические параметры'})).toBeVisible()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(button).toHaveFocus())
})
