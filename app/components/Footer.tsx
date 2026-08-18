import Image from "next/image";

const DISCORD_URL = "https://discord.gg/mWFsPg4Jx";

const COMMUNITY_LINKS = [
  { label: "Discord Server", href: DISCORD_URL },
];

/**
 * Home-page footer. Only ever rendered on the logged-out home page.
 */
export function Footer() {
  return (
    <footer className="relative z-10 border-t border-[rgba(200,168,75,0.12)] px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-10">
        {/* ── Brand + community ── */}
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col items-center gap-3 text-center sm:items-start sm:text-left">
            <Image
              src="/brand/logo.png?v=transparent-1"
              alt="Ayakashi"
              width={36}
              height={36}
              className="logo-filter h-9 w-9"
              unoptimized
            />
            <p className="font-ui max-w-xs text-xs leading-6 text-[rgba(200,168,75,0.45)]">
              The satellite analytics platform for environmental monitoring.
              Live deforestation alerts, GIS dashboards, and team collaboration.
            </p>
          </div>

          <div className="flex flex-col items-center gap-3 sm:items-end">
            <span className="font-ui text-[10px] font-bold uppercase tracking-[0.2em] text-[rgba(200,168,75,0.55)]">
              Community
            </span>
            <ul className="flex flex-col items-center gap-2 sm:items-end">
              {COMMUNITY_LINKS.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-ui flex items-center gap-1.5 text-xs text-[#a89880] transition-colors hover:text-[#c8a84b]"
                  >
                    {/* Discord icon */}
                    <svg viewBox="0 0 24 24" fill="currentColor" className="h-3 w-3 shrink-0" aria-hidden="true">
                      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
                    </svg>
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* ── Credits ── */}
        <div className="flex flex-col items-center gap-1 border-t border-[rgba(200,168,75,0.08)] pt-6 text-center">
          <p className="font-ui text-[10px] uppercase tracking-[0.15em] text-[rgba(200,168,75,0.3)]">
            Built by Xen Labs
          </p>
        </div>
      </div>
    </footer>
  );
}
