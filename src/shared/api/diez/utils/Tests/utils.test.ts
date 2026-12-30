import {expect, test} from 'vitest'

import {isApiRegistrationConfirmation} from '../utils'

test.each([
    null,
    undefined,
    false,
    'sys',
    {},
    {iface: 'sys'},
    {iface: 'user', method: 'setApiServer'},
    {iface: 'sys', method: 'login'},
])('отклоняет неподходящее подтверждение регистрации %j', (data) => {
    expect(isApiRegistrationConfirmation(data)).toBe(false)
})

test('принимает подтверждение регистрации с дополнительными серверными полями', () => {
    expect(isApiRegistrationConfirmation({iface: 'sys', method: 'setApiServer', extra: true})).toBe(
        true,
    )
})
