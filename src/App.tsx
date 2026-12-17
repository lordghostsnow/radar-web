import { useEffect, useState } from 'react'
import { AppShell } from './components/AppShell'
import { StoreProvider } from './data/store'
import type { DataSource } from './data/source'
import { parseShareParams } from './lib/linkedin'
import { go, useHashRoute } from './lib/route'
import { ConfigView } from './views/Config'
import { InboxView } from './views/Inbox'
import { PipelineView } from './views/Pipeline'
import { ShareView, type ShareParams } from './views/Share'
import { TodayView } from './views/Today'

/**
 * Reads what Android's share sheet sent (?title=&text=&url=), then removes it
 * from the address bar so a reload does not add the post twice.
 */
export function takeShareParams(): ShareParams | null {
  const share = parseShareParams(location.search)
  if (!share) return null
  try {
    history.replaceState(null, '', location.pathname + '#share')
  } catch {
    location.hash = 'share'
  }
  return share
}

function Routes({ share }: { share: ShareParams | null }) {
  const route = useHashRoute()
  return (
    <AppShell route={route}>
      {route === 'today' && <TodayView />}
      {route === 'inbox' && <InboxView />}
      {route === 'pipeline' && <PipelineView />}
      {route === 'config' && <ConfigView />}
      {route === 'share' && <ShareView key={share ? 'shared' : 'manual'} initial={share} />}
    </AppShell>
  )
}

export default function App({ source }: { source?: DataSource }) {
  const [share] = useState(takeShareParams)
  useEffect(() => {
    if (share) go('share')
  }, [share])
  return (
    <StoreProvider initialSource={source}>
      <Routes share={share} />
    </StoreProvider>
  )
}
