import Link from 'next/link';
import { GUIDES, SITE } from '@/lib/site';
import './guides.css';

export default function GuideLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="guide">
      <header>
        <Link href="/">{SITE.name}</Link>
        <Link href="/" className="open-app">
          Open the app
        </Link>
      </header>
      <main>{children}</main>
      <footer>
        <nav aria-label="Guides">
          {GUIDES.map(({ path, name }) => (
            <Link key={path} href={path}>
              {name}
            </Link>
          ))}
          <a href={SITE.repo}>GitHub</a>
          <a href="https://buymeacoffee.com/marcoslor">Buy me a coffee</a>
        </nav>
        <p>An unofficial project, not affiliated with AULA.</p>
      </footer>
    </div>
  );
}
