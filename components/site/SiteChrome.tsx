"use client";
import Analytics from "../Analytics";
import { usePathname } from "next/navigation";
import type { NativeRouteProps } from "../native/registry";
import { uiStringsFor } from "@/lib/ui-strings";
type Props = Pick<NativeRouteProps, "config"> & {
  route?: NativeRouteProps["route"];
  currentPath?: string;
};
export function SiteHeader({ config, currentPath }: Props) {
  const pathname = usePathname();
  const u = uiStringsFor(config.language);
  const links = config.nav.map((n) => (
    <a
      href={n.href}
      key={n.href}
      aria-current={(currentPath ?? pathname) === n.href ? "page" : undefined}
    >
      {n.label}
    </a>
  ));
  return (
    <>
      <a className="skip" href="#main">
        {u.skip}
      </a>
      <header className="top">
        <div className="wrap">
          <a className="brand" href="/">
            {config.brandLogo && (
              <img src={config.brandLogo} width={32} height={32} alt="" />
            )}
            {config.brandName}
          </a>
          <nav>{links}</nav>
          <details>
            <summary>{u.menu}</summary>
            <nav>{links}</nav>
          </details>
        </div>
      </header>
    </>
  );
}
export function ContactEmail() {
  return (
    <a className="site-contact-email" href="mailto:hello@xstitchtools.online">
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="18"
        height="18"
        focusable="false"
      >
        <path
          d="M3.5 5.5h17v13h-17zM4 6l8 6 8-6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>hello@xstitchtools.online</span>
    </a>
  );
}
export function SiteFooter({ config }: Pick<Props, "config">) {
  const groups = config.footerGroups ?? [];
  const policies = groups.find((g) =>
    g.links.some((l) => l.href === "/cookies/"),
  );
  return (
    <footer>
      <div className="wrap">
        <div className="groups">
          {groups.map((group) => (
            <div key={group.title}>
              <strong>{group.title}</strong>
              {group.links.map((n) => (
                <a href={n.href} key={n.href}>
                  {n.label}
                </a>
              ))}
              {group === policies && <Analytics />}
            </div>
          ))}
          {!policies && <Analytics />}
        </div>
        <ContactEmail />
        <p>{config.footerNote}</p>
      </div>
    </footer>
  );
}
