/**
 * The frame every Tasti demo shares: top bar, hero, footer. Only the words change
 * between demos; the shapes stay, so two demos read as one family.
 */
import { type ReactNode, useEffect, useState } from "react";
import { ButtonLink } from "./Button";
import { ArrowUpRight, GitHubIcon } from "./icons";
import { Logo } from "./Logo";
import { delay } from "./motion";
import { ThemeToggle } from "./ThemeToggle";

export const LINKS = {
  gallery: "https://demo.tasti.io",
  desk: "https://desk.tasti.io",
  harbour: "https://github.com/Tasti-io/harbour-data",
} as const;

export function TopBar({ name, source }: { name: string; source: string }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="topbar" data-scrolled={scrolled}>
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-[1180px] items-center gap-2 px-5">
        <a href="#top" className="flex items-center gap-2.5 rounded-lg font-semibold tracking-[-0.01em]">
          <Logo size={26} />
          <span className="text-[15.5px]">{name}</span>
          <span className="hidden text-[13px] font-medium text-muted sm:inline">by Tasti.io</span>
        </a>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <a
            href="#how"
            className="hidden rounded-lg px-2.5 py-1.5 text-[14px] font-medium text-muted transition-colors hover:text-fg sm:inline"
          >
            How it works
          </a>
          <a
            href={source}
            aria-label="Source on GitHub"
            title="Source on GitHub"
            className="inline-grid size-9 place-items-center rounded-xl text-muted transition hover:bg-surface-2 hover:text-fg"
          >
            <GitHubIcon />
          </a>
          <ThemeToggle />
          <ButtonLink href={LINKS.gallery} variant="default" size="sm" className="ml-1">
            All demos <ArrowUpRight size={15} />
          </ButtonLink>
        </div>
      </nav>
    </header>
  );
}

export function Hero({
  kicker,
  title,
  lead,
  children,
}: {
  kicker: string;
  title: ReactNode;
  lead: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative isolate overflow-x-clip" aria-labelledby="hero-title">
      <div className="hero-glow" aria-hidden="true" />
      <div className="hero-grid" aria-hidden="true" />
      <div className="relative z-[1] mx-auto max-w-[1180px] px-5 pt-12 pb-10 text-center sm:pt-20">
        <p className="kicker fade-up">{kicker}</p>
        <h1
          id="hero-title"
          className="display fade-up mx-auto mt-5 max-w-[15ch] text-[clamp(40px,7vw,84px)]"
          style={delay(60)}
        >
          {title}
        </h1>
        <p
          className="lead fade-up mx-auto mt-6 max-w-[60ch] text-[clamp(16.5px,1.6vw,19px)] leading-[1.55]"
          style={delay(120)}
        >
          {lead}
        </p>
        {children}
      </div>
    </section>
  );
}

export function Footer({ source, note, children }: { source: string; note: ReactNode; children?: ReactNode }) {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto flex max-w-[1180px] flex-col gap-6 px-5 py-10 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-[46ch]">
          <div className="flex items-center gap-2.5 font-semibold">
            <Logo size={22} /> Tasti.io demos
          </div>
          <p className="mt-3 text-[14px] text-muted">Harbour &amp; Co is invented. The machinery is not. {note}</p>
          {children}
        </div>
        <ul className="grid grid-cols-2 gap-x-8 gap-y-2 text-[14px] sm:text-right">
          <li>
            <a className="text-muted hover:text-fg" href={source}>
              Source on GitHub
            </a>
          </li>
          <li>
            <a className="text-muted hover:text-fg" href={LINKS.gallery}>
              All demos
            </a>
          </li>
          <li>
            <a className="text-muted hover:text-fg" href={LINKS.harbour}>
              Harbour &amp; Co data
            </a>
          </li>
          <li>
            <a className="text-muted hover:text-fg" href={LINKS.desk}>
              Tasti Desk
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}
