import {Navigate, useLocation} from 'react-router'

import {useSessionStore} from '@/entities/session'
import appIcon from '@/shared/assets/app-icon.png'
import {config} from '@/shared/config'
import {resolveWorkspacePosition} from '@/shared/lib/workspace-position'
import {Button} from '@/shared/ui/button'
import {Input} from '@/shared/ui/input'
import {Label} from '@/shared/ui/label'

import {useLogin} from '../hooks/useLogin'

export function LoginPage() {
    const {fields, errors, submit, pending, authenticated, error} = useLogin()
    const location = useLocation()
    const userId = useSessionStore((state) => state.user?.id)
    if (authenticated && userId !== undefined) {
        const expiredUserId = location.state?.expiredUserId
        const requested =
            expiredUserId == null || expiredUserId === userId
                ? location.state?.requested
                : undefined
        const target = resolveWorkspacePosition(userId, requested)
        return (
            <Navigate
                to={target.to}
                replace
                state={target.restored ? {restoringWorkspace: true} : null}
            />
        )
    }

    return (
        <main className="bg-muted/40 flex min-h-svh items-center justify-center p-6">
            <section aria-labelledby="login-heading" className="w-full max-w-sm">
                <div className="mb-10 flex items-center gap-3">
                    <img src={appIcon} alt="" className="size-9" />
                    <h1 className="text-3xl font-semibold tracking-tight">{config.appName}</h1>
                </div>
                <h2 id="login-heading" className="text-2xl font-semibold">
                    Вход в систему
                </h2>
                <p className="text-muted-foreground mt-2 text-sm">
                    Используйте вашу учётную запись.
                </p>
                <form onSubmit={submit} noValidate aria-busy={pending} className="mt-8 space-y-5">
                    <div className="space-y-2">
                        <Label htmlFor="login" className="block text-sm font-medium">
                            Логин
                        </Label>
                        <Input
                            id="login"
                            autoComplete="username"
                            disabled={pending}
                            aria-invalid={Boolean(errors.login)}
                            aria-describedby={errors.login ? 'login-error' : undefined}
                            {...fields.login}
                        />
                        {errors.login && (
                            <p id="login-error" className="text-destructive text-sm">
                                {errors.login.message}
                            </p>
                        )}
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="password" className="block text-sm font-medium">
                            Пароль
                        </Label>
                        <Input
                            id="password"
                            type="password"
                            autoComplete="current-password"
                            disabled={pending}
                            aria-invalid={Boolean(errors.password)}
                            aria-describedby={errors.password ? 'password-error' : undefined}
                            {...fields.password}
                        />
                        {errors.password && (
                            <p id="password-error" className="text-destructive text-sm">
                                {errors.password.message}
                            </p>
                        )}
                    </div>
                    {error && (
                        <p role="alert" className="text-destructive text-sm">
                            {error}
                        </p>
                    )}
                    <Button type="submit" disabled={pending} className="h-11 w-full">
                        {pending ? 'Входим…' : 'Войти'}
                    </Button>
                </form>
            </section>
        </main>
    )
}
