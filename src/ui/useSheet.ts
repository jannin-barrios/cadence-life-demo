import { useEffect, useRef } from 'react'

/** Opens a <dialog> as a sheet, and closes it with its animation. Spread `sheet` on the dialog. */
export function useSheet(onClose: () => void) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])

  /** Lets the sheet slide away before it is removed. With Reduce Motion there is nothing to wait for. */
  async function leave() {
    const sheet = dialog.current
    if (!sheet || sheet.dataset.leaving) return
    sheet.dataset.leaving = 'true'
    await Promise.allSettled(sheet.getAnimations().map((animation) => animation.finished))
    sheet.close() // returns the focus to where it was, then calls onClose
  }

  const sheet = {
    ref: dialog,
    onClose,
    onCancel: (event: { preventDefault: () => void }) => { event.preventDefault(); void leave() },
    'aria-labelledby': 'dialog-title',
  }
  return { sheet, leave }
}
