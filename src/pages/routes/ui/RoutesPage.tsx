import {PageHeader} from '@/shared/ui/page-header'

import {useRoutes} from '../hooks/useRoutes'
import {CurrentAnalyzer} from './CurrentAnalyzer'
import {RoutePurpose} from './RoutePurpose'
import {RoutesWorkspace} from './RoutesWorkspace'

export function RoutesPage() {
    const model = useRoutes()
    const workspace =
        !!model.route || model.emptyContext || (model.diagnostic && model.uid !== null)
    return (
        <section
            aria-label="Маршруты"
            className={
                workspace
                    ? 'bg-gray-5 min-h-full min-w-0 pb-6 lg:flex lg:h-[calc(100svh-3rem)] lg:flex-col'
                    : 'bg-gray-5 min-h-full min-w-0 pb-6'
            }
        >
            {workspace ? (
                <h1 className="sr-only">Маршруты агрегата</h1>
            ) : (
                <>
                    <PageHeader
                        className="bg-surface px-6 py-6"
                        rowClassName="min-h-17 items-center gap-3"
                        heading={
                            <div>
                                <CurrentAnalyzer />
                                <p className="text-ink-muted mb-2 text-xs">
                                    {model.selectedName ?? 'Агрегат не выбран'}
                                </p>
                                <h1 className="type-heading text-icon-action text-[28px]">
                                    Маршруты
                                </h1>
                            </div>
                        }
                    />
                    <div className="mx-6 mt-4">
                        <RoutePurpose model={model} />
                    </div>
                </>
            )}
            <RoutesWorkspace model={model} />
        </section>
    )
}
