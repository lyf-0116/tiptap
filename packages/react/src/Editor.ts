import type { Editor } from '@tiptap/core'
import type { ReactPortal } from 'react'

import type { ReactRenderer } from './ReactRenderer.js'

export type EditorWithContentComponent = Editor & {
  contentComponent?: ContentComponent | null
  isEditorContentInitialized?: boolean
}

export type ContentRendererStore = {
  subscribe: (callback: () => void) => () => void
  getSnapshot: () => ReactPortal | undefined
  getServerSnapshot: () => ReactPortal | undefined
}

export type ContentComponent = {
  setRenderer(id: string, renderer: ReactRenderer): void
  removeRenderer(id: string): void
  subscribe: (callback: () => void) => () => void
  getSnapshot: () => Record<string, ReactPortal>
  getServerSnapshot: () => Record<string, ReactPortal>
  subscribeRenderer: (id: string, callback: () => void) => () => void
  getRendererSnapshot: (id: string) => ReactPortal | undefined
  getServerRendererSnapshot: (id: string) => ReactPortal | undefined
  getRendererStore: (id: string) => ContentRendererStore
}
