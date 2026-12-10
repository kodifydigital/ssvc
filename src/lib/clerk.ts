import { dark } from '@clerk/ui/themes'

/** Clerk widgets in the SSVC colours (fire red, gold, black). The card is transparent so it sits inside our own panel. */
export const clerkAppearance = {
  baseTheme: dark,
  variables: { colorPrimary: '#e5251b', colorBackground: '#0c0506', colorText: '#fff1d6', colorInputBackground: 'rgba(255,255,255,.06)', borderRadius: '0.75rem' },
  elements: { rootBox: 'w-full', cardBox: 'w-full shadow-none', card: 'w-full bg-transparent shadow-none border-0 p-0', footer: 'bg-transparent' },
}
