import type { Editor } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import type { ForwardedRef, HTMLProps, LegacyRef, MutableRefObject } from 'react'
import React, { forwardRef } from 'react'
import ReactDOM from 'react-dom'
import { useSyncExternalStore } from 'use-sync-external-store/shim/index.js'

import type {
  ContentComponent,
  ContentRendererStore,
  EditorWithContentComponent,
} from './Editor.js'
import { handleMobileEnter } from './handleMobileEnter.js'
import type { ReactRenderer } from './ReactRenderer.js'

const mobileEnterPluginKey = new PluginKey('reactMobileEnter')

const mergeRefs = <T extends HTMLDivElement>(
  ...refs: Array<MutableRefObject<T> | LegacyRef<T> | undefined>
) => {
  return (node: T) => {
    refs.forEach(ref => {
      if (typeof ref === 'function') {
        ref(node)
      } else if (ref) {
        ;(ref as MutableRefObject<T | null>).current = node
      }
    })
  }
}

/**
 * This component renders all of the editor's node views.
 */
const Portal: React.FC<{ contentComponent: ContentComponent; id: string }> = React.memo(
  ({ contentComponent, id }) => {
    const store = contentComponent.getRendererStore(id)
    const renderer = useSyncExternalStore(
      store.subscribe,
      store.getSnapshot,
      store.getServerSnapshot,
    )

    return renderer ?? null
  },
)

Portal.displayName = 'Portal'

const Portals: React.FC<{ contentComponent: ContentComponent }> = ({ contentComponent }) => {
  // Structural changes only. Each portal subscribes to its own renderer.
  const renderers = useSyncExternalStore(
    contentComponent.subscribe,
    contentComponent.getSnapshot,
    contentComponent.getServerSnapshot,
  )

  return (
    <>
      {Object.keys(renderers).map(id => (
        <Portal key={id} contentComponent={contentComponent} id={id} />
      ))}
    </>
  )
}

export interface EditorContentProps extends HTMLProps<HTMLDivElement> {
  editor: Editor | null
  innerRef?: ForwardedRef<HTMLDivElement | null>
}

export function createContentComponent(): ContentComponent {
  type RendererSubscribers = {
    subscribers: Set<() => void>
    isNotificationQueued: boolean
  }

  const subscribers = new Set<() => void>()
  const renderers = new Map<string, React.ReactPortal>()
  const rendererSubscribers = new Map<string, RendererSubscribers>()
  const rendererStores = new Map<string, ContentRendererStore>()
  let snapshot: Record<string, React.ReactPortal> = {}
  let isNotificationQueued = false

  const notifyStructure = () => {
    if (isNotificationQueued || !subscribers.size) {
      return
    }

    isNotificationQueued = true

    queueMicrotask(() => {
      isNotificationQueued = false
      subscribers.forEach(subscriber => subscriber())
    })
  }

  const notifyRenderer = (id: string) => {
    const entry = rendererSubscribers.get(id)

    if (!entry || entry.isNotificationQueued || !entry.subscribers.size) {
      return
    }

    entry.isNotificationQueued = true

    queueMicrotask(() => {
      entry.isNotificationQueued = false
      entry.subscribers.forEach(subscriber => subscriber())
    })
  }

  const subscribeRenderer = (id: string, callback: () => void) => {
    let entry = rendererSubscribers.get(id)

    if (!entry) {
      entry = {
        subscribers: new Set<() => void>(),
        isNotificationQueued: false,
      }
      rendererSubscribers.set(id, entry)
    }

    const currentEntry = entry

    currentEntry.subscribers.add(callback)

    return () => {
      currentEntry.subscribers.delete(callback)

      if (!currentEntry.subscribers.size) {
        rendererSubscribers.delete(id)

        if (!renderers.has(id)) {
          rendererStores.delete(id)
        }
      }
    }
  }

  return {
    /**
     * Subscribe to the editor instance's changes.
     */
    subscribe(callback: () => void) {
      subscribers.add(callback)
      return () => {
        subscribers.delete(callback)
      }
    },
    getSnapshot() {
      return snapshot
    },
    getServerSnapshot() {
      return snapshot
    },
    /**
     * Adds a new NodeView Renderer to the editor.
     */
    setRenderer(id: string, renderer: ReactRenderer) {
      const portal = ReactDOM.createPortal(renderer.reactElement, renderer.element, id)
      const isNewRenderer = !renderers.has(id)

      renderers.set(id, portal)

      if (!isNewRenderer) {
        // Keep the structural snapshot stable, but expose the latest portal.
        snapshot[id] = portal
      } else {
        snapshot = {
          ...snapshot,
          [id]: portal,
        }
        notifyStructure()
      }

      notifyRenderer(id)
    },
    /**
     * Removes a NodeView Renderer from the editor.
     */
    removeRenderer(id: string) {
      if (!renderers.delete(id)) {
        return
      }

      snapshot = { ...snapshot }
      delete snapshot[id]
      notifyStructure()
    },
    subscribeRenderer,
    getRendererSnapshot(id) {
      return renderers.get(id)
    },
    getServerRendererSnapshot(id) {
      return renderers.get(id)
    },
    getRendererStore(id) {
      let store = rendererStores.get(id)

      if (!store) {
        store = {
          subscribe: callback => subscribeRenderer(id, callback),
          getSnapshot: () => renderers.get(id),
          getServerSnapshot: () => renderers.get(id),
        }
        rendererStores.set(id, store)
      }

      return store
    },
  }
}

export class PureEditorContent extends React.Component<
  EditorContentProps,
  { hasContentComponentInitialized: boolean }
> {
  editorContentRef: React.RefObject<any>

  constructor(props: EditorContentProps) {
    super(props)
    this.editorContentRef = React.createRef()
  }

  componentDidMount() {
    this.init()
  }

  componentDidUpdate() {
    this.init()
  }

  init() {
    const editor = this.props.editor as EditorWithContentComponent | null

    if (editor && !editor.isDestroyed) {
      if (editor.contentComponent) {
        return
      }

      const element = this.editorContentRef.current

      editor.unmount()
      editor.contentComponent = createContentComponent()
      editor.mount(element)

      editor.registerPlugin(
        new Plugin({
          key: mobileEnterPluginKey,
          props: {
            handleDOMEvents: {
              beforeinput: (_view, event) => handleMobileEnter(editor, event),
            },
          },
        }),
      )

      editor.isEditorContentInitialized = true

      this.forceUpdate()
    }
  }

  componentWillUnmount() {
    const editor = this.props.editor as EditorWithContentComponent | null

    if (!editor) {
      return
    }

    editor.isEditorContentInitialized = false

    if (!editor.isDestroyed) {
      editor.unregisterPlugin(mobileEnterPluginKey)
    }
    editor.unmount()
    editor.contentComponent = null
  }

  render() {
    const { editor, innerRef, ...rest } = this.props

    return (
      <>
        <div ref={mergeRefs(innerRef, this.editorContentRef)} {...rest} />
        {/* @ts-ignore */}
        {editor?.contentComponent && <Portals contentComponent={editor.contentComponent} />}
      </>
    )
  }
}

// EditorContent should be re-created whenever the Editor instance changes
const EditorContentWithKey = forwardRef<HTMLDivElement, EditorContentProps>(
  (props: Omit<EditorContentProps, 'innerRef'>, ref) => {
    const key = React.useMemo(() => {
      return Math.floor(Math.random() * 0xffffffff).toString()
      // oxlint-disable-next-line react-hooks/exhaustive-deps
    }, [props.editor])

    // Can't use JSX here because it conflicts with the type definition of Vue's JSX, so use createElement
    return React.createElement(PureEditorContent, {
      key,
      innerRef: ref,
      ...props,
    })
  },
)

export const EditorContent = React.memo(EditorContentWithKey)
