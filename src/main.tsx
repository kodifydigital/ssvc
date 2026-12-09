import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ClerkProvider } from '@clerk/clerk-react'
import App from './App'
import { clerkAppearance } from './lib/clerk'
import './index.css'

const key = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY as string | undefined

createRoot(document.getElementById('root')!).render(
  key ? (
    <ClerkProvider publishableKey={key} appearance={clerkAppearance} afterSignOutUrl="/">
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ClerkProvider>
  ) : (
    <div className="grid min-h-screen place-items-center p-8 text-center">
      <p>Missing <code>VITE_CLERK_PUBLISHABLE_KEY</code>. Copy <code>.env.example</code> to <code>.env.local</code> and add your Clerk key.</p>
    </div>
  ),
)
