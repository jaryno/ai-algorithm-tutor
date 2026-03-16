import ClientApp from '@/src/components/ClientApp'

// Server Component wrapper: keeps server render minimal and defers all
// client-only logic (Monaco, hooks, Web Workers) to ClientApp.
export default function Home() {
  return <ClientApp />
}