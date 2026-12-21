'use client'
import Analytics from '../Analytics'
import {usePathname} from 'next/navigation'
import type {NativeRouteProps} from '../native/registry'
import {uiStringsFor} from '@/lib/ui-strings'
type Props=Pick<NativeRouteProps,'config'>&{route?: NativeRouteProps['route'];currentPath?:string}
export function SiteHeader({config,currentPath}:Props){const pathname=usePathname();const u=uiStringsFor(config.language); const links=config.nav.map(n=><a href={n.href} key={n.href} aria-current={(currentPath??pathname)===n.href?'page':undefined}>{n.label}</a>)
return <><a className="skip" href="#main">{u.skip}</a><header className="top"><div className="wrap"><a className="brand" href="/">{config.brandLogo&&<img src={config.brandLogo} width={32} height={32} alt=""/>}{config.brandName}</a><nav>{links}</nav><details><summary>{u.menu}</summary><nav>{links}</nav></details></div></header></>}
export function SiteFooter({config}:Pick<Props,'config'>){return <footer><div className="wrap"><div className="groups">{config.footerGroups?.map(group=><div key={group.title}><strong>{group.title}</strong>{group.links.map(n=><a href={n.href} key={n.href}>{n.label}</a>)}</div>)}</div><p>{config.footerNote}</p><a href="https://shipsite.ai">{uiStringsFor(config.language).credit}</a></div><Analytics/></footer>}
