import { createContext, useContext, useEffect, useId } from 'react'

export interface UnsavedChangesContextValue {
  hasUnsavedChanges: boolean
  setSourceDirty: (sourceId: string, dirty: boolean) => void
  confirmNavigation: (action: () => void) => void
}

export const UnsavedChangesContext = createContext<UnsavedChangesContextValue>({
  hasUnsavedChanges: false,
  setSourceDirty: () => {},
  confirmNavigation: (action) => action(),
})

export function useUnsavedChangesGuard(isDirty: boolean) {
  const sourceId = useId()
  const { setSourceDirty } = useContext(UnsavedChangesContext)

  useEffect(() => {
    setSourceDirty(sourceId, isDirty)
    return () => {
      setSourceDirty(sourceId, false)
    }
  }, [isDirty, setSourceDirty, sourceId])
}

export function useConfirmUnsavedNavigation() {
  return useContext(UnsavedChangesContext).confirmNavigation
}
