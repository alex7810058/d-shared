import {Link} from 'react-router'

import {paths} from '@/shared/config/routes'
import {Button} from '@/shared/ui/button'

export function NotFoundPage() {
    return (
        <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6">
            <h1 className="text-2xl font-semibold">Страница не найдена</h1>
            <Button asChild>
                <Link to={paths.home}>На главную</Link>
            </Button>
        </main>
    )
}
