import { beforeEach, expect, it } from 'vitest'
import { addItem, createItem, createProject, updateItem, updateRoom } from '../src/domain/design'
import { flushSave, useEditor } from '../src/state/editorStore'
import { projects } from '../src/services/storage'

const s = () => useEditor.getState()
const items = () => s().project!.design.items
beforeEach(() => s().open(createProject('t', {})))

it('undoes and redoes, and a new edit clears redo', () => {
  s().edit(addItem(createItem('desk')))
  s().edit(addItem(createItem('sofa')))
  s().undo(); expect(items()).toHaveLength(1)
  s().redo(); expect(items()).toHaveLength(2)
  s().undo(); s().undo(); s().undo(); expect(items()).toHaveLength(0)
  s().edit(addItem(createItem('plant'))); expect(s().future).toHaveLength(0)
})
it('makes one undo step per drag, and none for a click', () => {
  s().edit(addItem(createItem('desk')))
  const { id, x } = items()[0]
  s().beginGesture()
  for (let i = 1; i < 20; i++) s().edit(updateItem(id, { x: x + i }))
  s().endGesture()
  expect(s().past).toHaveLength(2)
  s().undo(); expect(items()[0].x).toBe(x)
  s().beginGesture(); s().endGesture(); expect(s().past).toHaveLength(1)
})
it('merges quick changes with the same key only', () => {
  s().edit(updateRoom({ wallColor: '#111111' }), 'wall')
  s().edit(updateRoom({ wallColor: '#222222' }), 'wall')
  s().edit(updateRoom({ floorColor: '#222222' }), 'floor')
  expect(s().past).toHaveLength(2)
})
it('drops the selection when undo removes the selected item', () => {
  const item = createItem('desk')
  s().edit(addItem(item)); s().select(item.id); s().undo()
  expect(s().selectedId).toBeNull()
})
it('saves and reads back', async () => {
  s().edit(addItem(createItem('desk')))
  expect(s().saveState).toBe('saving')
  await flushSave()
  expect(s().saveState).toBe('saved')
  expect((await projects.get(s().project!.id))?.design.items).toHaveLength(1)
})
