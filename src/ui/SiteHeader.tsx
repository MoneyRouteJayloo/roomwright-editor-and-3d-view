import { APP_NAME } from '../config'

export function SiteHeader({ current }: { current: 'home' | 'builder' }) {
  return (
    <header className="site-header">
      <a className="brand" href="#home">
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden><path d="M3 21V3h18v18h-8M3 12h7" fill="none" stroke="currentColor" strokeWidth="2.6" /></svg>
        {APP_NAME}
      </a>
      <nav aria-label="Main">
        <a href="#home" aria-current={current === 'home' ? 'page' : undefined}>Rooms</a>
        <a href="#builder" aria-current={current === 'builder' ? 'page' : undefined}>DIY builder</a>
      </nav>
    </header>
  )
}
