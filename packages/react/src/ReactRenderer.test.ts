import type { Editor } from '@tiptap/core'
import React from 'react'
import { describe, expect, it, vi } from 'vite-plus/test'

import type { ContentComponent } from './Editor.js'
import { ReactRenderer } from './ReactRenderer.js'

const Component = (props: { label?: string }) => React.createElement('span', null, props.label)

const createContentComponent = () => {
  const setRenderer = vi.fn()

  return {
    contentComponent: {
      setRenderer,
      removeRenderer: vi.fn(),
      subscribe: () => () => {},
      getSnapshot: () => ({}),
      getServerSnapshot: () => ({}),
      subscribeRenderer: () => () => {},
      getRendererSnapshot: () => undefined,
      getServerRendererSnapshot: () => undefined,
      getRendererStore: () => ({
        subscribe: () => () => {},
        getSnapshot: () => undefined,
        getServerSnapshot: () => undefined,
      }),
    } satisfies ContentComponent,
    setRenderer,
  }
}

const createEditor = (contentComponent: ContentComponent) =>
  ({
    contentComponent,
    isEditorContentInitialized: true,
  }) as unknown as Editor

describe('ReactRenderer', () => {
  it('publishes only when the rendered element changes', () => {
    const { contentComponent, setRenderer } = createContentComponent()
    const renderer = new ReactRenderer(Component, {
      editor: createEditor(contentComponent),
      props: { label: 'same' },
    })

    expect(setRenderer).toHaveBeenCalledTimes(1)

    renderer.render()

    expect(setRenderer).toHaveBeenCalledTimes(1)

    renderer.updateProps({ label: 'changed' })

    expect(setRenderer).toHaveBeenCalledTimes(2)
  })

  it('removes attributes that are no longer provided and restores the base class', () => {
    const { contentComponent } = createContentComponent()
    const renderer = new ReactRenderer(Component, {
      editor: createEditor(contentComponent),
      className: 'base card',
    })

    renderer.updateAttributes({
      class: 'selected',
      'data-color': 'red',
    })

    expect(renderer.element.className).toBe('react-renderer base card selected')
    expect(renderer.element.getAttribute('data-color')).toBe('red')

    renderer.updateAttributes({ class: 'selected' })

    expect(renderer.element.hasAttribute('data-color')).toBe(false)

    renderer.updateAttributes({})

    expect(renderer.element.className).toBe('react-renderer base card')
  })
})
