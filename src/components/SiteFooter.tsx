import { ArrowLeft } from 'lucide-react';
import './site-footer.css';

// Public navigation only: the Hub receives no credentials or private library data.
const HUB_URL = 'https://taiyous-shared-core.pages.dev/';

export default function SiteFooter() {
  return <footer className="site-credit-footer">
    <a className="site-hub-link" href={HUB_URL} rel="noreferrer">
      <ArrowLeft size={15} aria-hidden="true" /> Back to Taiyou Hub
    </a>
    <span className="site-credit-text">© {new Date().getFullYear()} Taiyou's Novel Library <span aria-hidden="true">·</span> Created by Taiyou</span>
  </footer>;
}
