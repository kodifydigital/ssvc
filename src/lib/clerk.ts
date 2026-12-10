/**
 * Clerk widgets in the SSVC colours (fire red, gold, cream on black).
 * Clerk Core 3 names: colorForeground = text, colorMutedForeground = hints/labels, colorInput = field background.
 * The card itself is made transparent in index.css so the form sits inside our own panel.
 */
export const clerkAppearance = {
  variables: {
    colorPrimary: '#e5251b',
    colorPrimaryForeground: '#ffffff',
    colorBackground: '#0c0506',
    colorForeground: '#fff1d6',
    colorMutedForeground: 'rgba(255,241,214,.75)',
    colorNeutral: '#fff1d6',
    colorInput: 'rgba(255,255,255,.08)',
    colorInputForeground: '#fff1d6',
    colorBorder: 'rgba(255,241,214,.28)',
    colorDanger: '#ff7a6e',
    colorSuccess: '#34d399',
    colorRing: '#f6b92b',
    borderRadius: '0.75rem',
    fontSize: '1rem',
  },
}
