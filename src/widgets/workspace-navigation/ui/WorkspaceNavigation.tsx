import {
    BookOpen,
    ChartNoAxesCombined,
    ClipboardList,
    Database,
    Download,
    LogOut,
    FileChartColumn,
    Route,
    SlidersHorizontal,
    TrendingUp,
    Wrench,
} from 'lucide-react'
import {useState} from 'react'
import {NavLink, useLocation} from 'react-router'

import {requestLogout, useSessionStore} from '@/entities/session'
import {getEquipmentTreeSearch} from '@/features/equipment-tree'
import appIcon from '@/shared/assets/app-icon.png'
import {paths, workspaceSections} from '@/shared/config/routes'
import {cn} from '@/shared/lib/utils'
import {Button} from '@/shared/ui/button'
import {Popover, PopoverContent, PopoverTrigger} from '@/shared/ui/popover'
import {ScrollArea} from '@/shared/ui/scroll-area'

import {useActiveLinkScroll} from '../hooks/useActiveLinkScroll'

const icons = {
    [paths.dataImport]: Download,
    [paths.measurementRoutes]: Route,
    [paths.trends]: ChartNoAxesCombined,
    [paths.forecasts]: TrendingUp,
    [paths.workOrders]: ClipboardList,
    [paths.database]: Database,
    [paths.reports]: FileChartColumn,
    [paths.catalogs]: BookOpen,
    [paths.operations]: Wrench,
    [paths.settings]: SlidersHorizontal,
}
const groups = [
    {id: 'main', title: null},
    {id: 'configuration', title: 'Конфигурация'},
    {id: 'service', title: 'Сервис'},
    {id: 'settings', title: null},
] as const
const navigationGroups = groups.map((group) => ({
    ...group,
    items: workspaceSections.filter(
        (item) => item.group === group.id && item.path !== paths.trends,
    ),
}))

export function WorkspaceNavigation() {
    const {pathname, search} = useLocation()
    const active = useActiveLinkScroll(pathname)
    const inCatalogs = pathname.replace(/\/$/, '') === paths.catalogs
    const currentTreeSearch = getEquipmentTreeSearch(search)
    const [savedTreeSearch, setSavedTreeSearch] = useState(inCatalogs ? '' : currentTreeSearch)
    if (!inCatalogs && savedTreeSearch !== currentTreeSearch) setSavedTreeSearch(currentTreeSearch)
    const treeSearch = inCatalogs ? savedTreeSearch : currentTreeSearch
    const userName = useSessionStore((state) => state.user?.name) ?? ''
    return (
        <nav
            aria-label="Основная навигация"
            className="bg-nav text-ink-inverse flex h-svh w-22 shrink-0 flex-col"
        >
            <ScrollArea orientation="vertical" type="hover" className="min-h-0 flex-1">
                {navigationGroups.map((group) => (
                    <div
                        key={group.id}
                        className={
                            group.id === 'settings'
                                ? 'mt-3 border-t border-white/30 pt-3'
                                : undefined
                        }
                    >
                        {group.title && (
                            <h2 className="mx-1 mt-3 border-t border-white/30 pt-3 pb-2 text-center text-[11px] leading-3.5">
                                {group.title}
                            </h2>
                        )}
                        <ul>
                            {group.items.map((item) => {
                                const Icon = item.path === paths.home ? null : icons[item.path]
                                return (
                                    <li key={item.path}>
                                        <NavLink
                                            ref={item.path === pathname ? active : undefined}
                                            to={{
                                                pathname: item.path,
                                                search:
                                                    item.path === paths.catalogs ? '' : treeSearch,
                                            }}
                                            end={item.path === paths.home}
                                            className={({isActive}) =>
                                                cn(
                                                    'flex min-h-16 flex-col items-center justify-center gap-1.5 px-1 py-1.5 text-center text-[11px] leading-3.5 [@media(max-height:824px)]:min-h-14 [@media(max-height:824px)]:gap-1 [@media(max-height:824px)]:py-1 -outline-offset-4 focus-visible:outline-2 focus-visible:outline-current',
                                                    isActive
                                                        ? 'bg-nav-active text-ink'
                                                        : 'hover:bg-accent-90',
                                                )
                                            }
                                        >
                                            {!Icon ? (
                                                <img src={appIcon} alt="" className="size-7" />
                                            ) : (
                                                <Icon
                                                    aria-hidden="true"
                                                    className="size-7"
                                                    strokeWidth={1.5}
                                                />
                                            )}
                                            <span>{item.title}</span>
                                        </NavLink>
                                    </li>
                                )
                            })}
                        </ul>
                    </div>
                ))}
            </ScrollArea>
            <div className="flex shrink-0 justify-center border-t border-white/30 py-3">
                <Popover>
                    <PopoverTrigger asChild>
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label={userName || 'Пользователь'}
                            className="hover:bg-accent-90 size-10 rounded-full border border-white/50 text-base font-medium text-inherit hover:text-inherit"
                        >
                            {Array.from(userName.trim())[0]?.toLocaleUpperCase('ru') || '?'}
                        </Button>
                    </PopoverTrigger>
                    <PopoverContent side="right" align="end" className="w-48 p-2">
                        <p className="truncate px-2 py-1.5 text-sm font-medium">{userName}</p>
                        <Button
                            variant="ghost"
                            className="w-full justify-start"
                            onClick={requestLogout}
                        >
                            <LogOut aria-hidden="true" />
                            Выйти
                        </Button>
                    </PopoverContent>
                </Popover>
            </div>
        </nav>
    )
}
