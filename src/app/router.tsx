import {Navigate, type RouteObject} from 'react-router'

import {CatalogsPage} from '@/pages/catalogs'
import {DataImportPage} from '@/pages/data-import'
import {DatabasePage} from '@/pages/database'
import {ForecastsPage} from '@/pages/forecasts'
import {HomePage} from '@/pages/home'
import {LoginPage} from '@/pages/login'
import {NotFoundPage} from '@/pages/not-found'
import {OperationsPage} from '@/pages/operations'
import {PlaceholderPage} from '@/pages/placeholder'
import {ReportsPage} from '@/pages/reports'
import {RoutesPage} from '@/pages/routes'
import {SettingsPage} from '@/pages/settings'
import {WorkOrdersPage} from '@/pages/work-orders'
import {paths, workspaceSections} from '@/shared/config/routes'

import {HomeSchemeActions} from './HomeSchemeActions'
import {RequireSession} from './RequireSession'
import {WorkspaceLayout} from './WorkspaceLayout'

export const routes: RouteObject[] = [
    {path: paths.login, element: <LoginPage />},
    {
        element: <RequireSession />,
        children: [
            {
                element: <WorkspaceLayout />,
                children: [
                    {path: paths.measurements, element: <Navigate to={paths.home} replace />},
                    ...workspaceSections.map((section) => ({
                        path: section.path,
                        element:
                            section.path === paths.workOrders ? (
                                <WorkOrdersPage />
                            ) : section.path === paths.home ? (
                                <HomePage SchemeActions={HomeSchemeActions} />
                            ) : section.path === paths.catalogs ? (
                                <CatalogsPage />
                            ) : section.path === paths.dataImport ? (
                                <DataImportPage />
                            ) : section.path === paths.database ? (
                                <DatabasePage />
                            ) : section.path === paths.measurementRoutes ? (
                                <RoutesPage />
                            ) : section.path === paths.forecasts ? (
                                <ForecastsPage />
                            ) : section.path === paths.reports ? (
                                <ReportsPage />
                            ) : section.path === paths.operations ? (
                                <OperationsPage />
                            ) : section.path === paths.settings ? (
                                <SettingsPage />
                            ) : (
                                <PlaceholderPage title={section.title} />
                            ),
                    })),
                ],
            },
        ],
    },
    {path: '*', element: <NotFoundPage />},
]
