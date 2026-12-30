import { useLayoutEffect } from 'react'
import { BuilderPage } from './features/builder/BuilderPage'
import { EditorPage } from './features/editor/EditorPage'
import { HomePage } from './features/home/HomePage'
import { useRoute } from './state/route'
import { ToastHost } from './ui/toast'

export function App() {
  const route = useRoute()
  useLayoutEffect(() => { scrollTo(0, 0) }, [route])
  return (
    <>
      {route.page === 'design' ? <EditorPage key={route.id} id={route.id} /> : route.page === 'builder' ? <BuilderPage /> : <HomePage />}
      <ToastHost />
    </>
  )
}
