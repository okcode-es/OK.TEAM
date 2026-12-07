import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { UnsavedChangesContext } from '@/lib/unsavedChanges'

export function UnsavedChangesProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const dirtySourcesRef = useRef<Set<string>>(new Set())
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null)

  const setSourceDirty = useCallback((sourceId: string, dirty: boolean) => {
    const next = dirtySourcesRef.current
    const had = next.has(sourceId)
    if (dirty && !had) {
      next.add(sourceId)
      setHasUnsavedChanges(next.size > 0)
    } else if (!dirty && had) {
      next.delete(sourceId)
      setHasUnsavedChanges(next.size > 0)
    }
  }, [])

  useEffect(() => {
    if (!hasUnsavedChanges) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [hasUnsavedChanges])

  const confirmNavigation = useCallback((action: () => void) => {
    if (dirtySourcesRef.current.size === 0) {
      action()
      return
    }
    setPendingAction(() => action)
  }, [])

  const handleConfirmDiscard = () => {
    const action = pendingAction
    dirtySourcesRef.current.clear()
    setHasUnsavedChanges(false)
    setPendingAction(null)
    action?.()
  }

  const value = useMemo(
    () => ({
      hasUnsavedChanges,
      setSourceDirty,
      confirmNavigation,
    }),
    [hasUnsavedChanges, setSourceDirty, confirmNavigation],
  )

  return (
    <UnsavedChangesContext.Provider value={value}>
      {children}
      <AlertDialog
        open={pendingAction !== null}
        onOpenChange={(open) => {
          if (!open) setPendingAction(null)
        }}
      >
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('common.unsavedChanges.title')}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('common.unsavedChanges.description')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>
              {t('common.unsavedChanges.stay')}
            </AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={handleConfirmDiscard}
            >
              {t('common.unsavedChanges.discard')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </UnsavedChangesContext.Provider>
  )
}
