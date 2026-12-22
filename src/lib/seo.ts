// Per-page search-engine tags. The page "/" and "/register" can be found on Google; everything else (member pages, admin,
// login) is marked noindex. The default tags live in index.html; this only changes them while the visitor moves around.
const SITE = 'https://ssvc.kodifydigital.com'
const DEFAULT_TITLE = 'Shrimp Spikers Volleyball Club (SSVC) | Join our volleyball club'
const DEFAULT_DESC = 'Shrimp Spikers Volleyball Club (SSVC): weekly volleyball sessions, friendly matches and tournaments. Register online, pay by QR and get approved to play.'

const PAGES: Record<string, { title: string; description: string } | undefined> = {
  '/': { title: DEFAULT_TITLE, description: DEFAULT_DESC },
  '/register': { title: 'Become a member | Shrimp Spikers Volleyball Club (SSVC)', description: 'Join Shrimp Spikers Volleyball Club: fill in the short form, pay your yearly membership by QR and get approved to play.' },
}

function setMeta(selector: string, create: () => HTMLElement, attr: string, value: string) {
  let el = document.head.querySelector<HTMLElement>(selector)
  if (!el) { el = create(); document.head.appendChild(el) }
  el.setAttribute(attr, value)
}

export function applySeo(pathname: string) {
  const path = pathname.replace(/\/+$/, '') || '/'
  const page = PAGES[path]
  const mk = (tag: string, k: string, v: string) => () => { const e = document.createElement(tag); e.setAttribute(k, v); return e }
  document.title = page?.title ?? 'SSVC | Shrimp Spikers Volleyball Club'
  setMeta('meta[name="description"]', mk('meta', 'name', 'description'), 'content', page?.description ?? DEFAULT_DESC)
  setMeta('meta[name="robots"]', mk('meta', 'name', 'robots'), 'content', page ? 'index, follow, max-image-preview:large' : 'noindex, nofollow')
  setMeta('link[rel="canonical"]', mk('link', 'rel', 'canonical'), 'href', SITE + (page ? path : '/'))
  setMeta('meta[property="og:url"]', mk('meta', 'property', 'og:url'), 'content', SITE + (page ? path : '/'))
  setMeta('meta[property="og:title"]', mk('meta', 'property', 'og:title'), 'content', page?.title ?? DEFAULT_TITLE)
}
