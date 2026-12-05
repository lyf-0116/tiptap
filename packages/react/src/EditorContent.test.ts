import React from 'react'
import { describe, expect, it, vi } from 'vite-plus/test'

import { createContentComponent } from './EditorContent.js'
import type { ReactRenderer } from './ReactRenderer.js'

const createRenderer = (id: string) =>
  ({
    reactElement: React.createElement('span', null, id),
    element: document.createElement('div'),
  }) as ReactRenderer

describe('createContentComponent', () => {
  it('batches synchronous renderer change notifications', async () => {
    const contentComponent = createContentComponent()
    const subscriber = vi.fn()

    contentComponent.subscribe(subscriber)

    contentComponent.setRenderer('first', createRenderer('first'))
    contentComponent.setRenderer('second', createRenderer('second'))

    expect(Object.keys(contentComponent.getSnapshot())).toEqual(['first', 'second'])
    expect(subscriber).not.toHaveBeenCalled()

    await Promise.resolve()

    expect(subscriber).toHaveBeenCalledTimes(1)

    contentComponent.removeRenderer('first')
    contentComponent.removeRenderer('second')

    expect(Object.keys(contentComponent.getSnapshot())).toEqual([])

    await Promise.resolve()

    expect(subscriber).toHaveBeenCalledTimes(2)
  })

  it('notifies only the renderer whose entry changed', async () => {
    const contentComponent = createContentComponent()
    const structuralSubscriber = vi.fn()
    const firstSubscriber = vi.fn()
    const secondSubscriber = vi.fn()

    contentComponent.subscribe(structuralSubscriber)
    contentComponent.setRenderer('first', createRenderer('first'))
    contentComponent.setRenderer('second', createRenderer('second'))

    await Promise.resolve()

    expect(structuralSubscriber).toHaveBeenCalledTimes(1)

    contentComponent.subscribeRenderer('first', firstSubscriber)
    contentComponent.subscribeRenderer('second', secondSubscriber)

    contentComponent.setRenderer('first', createRenderer('first updated'))

    await Promise.resolve()

    expect(firstSubscriber).toHaveBeenCalledTimes(1)
    expect(secondSubscriber).not.toHaveBeenCalled()
    expect(structuralSubscriber).toHaveBeenCalledTimes(1)
    expect(contentComponent.getRendererSnapshot('first')?.key).toBe('first')
  })

  it('does not notify when removing an unknown renderer', async () => {
    const contentComponent = createContentComponent()
    const subscriber = vi.fn()

    contentComponent.subscribe(subscriber)
    contentComponent.removeRenderer('missing')

    await Promise.resolve()

    expect(subscriber).not.toHaveBeenCalled()
  })
})
