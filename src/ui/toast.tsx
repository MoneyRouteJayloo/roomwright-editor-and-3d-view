import { create } from 'zustand'

interface Toast { id: number; text: string; action?: { label: string; run(): void } }
const useToast = create<{ toast: Toast | null }>(() => ({ toast: null }))
let timer: ReturnType<typeof setTimeout>

export function showToast(text: string, action?: Toast['action']) {
  clearTimeout(timer)
  useToast.setState({ toast: { id: Date.now(), text, action } })
  timer = setTimeout(() => useToast.setState({ toast: null }), action ? 8000 : 4000)
}

export function ToastHost() {
  const { toast } = useToast()
  return (
    <div className="toast-host" role="status">
      {toast && (
        <div className="toast" key={toast.id}>
          {toast.text}
          {toast.action && (
            <button onClick={() => { toast.action!.run(); useToast.setState({ toast: null }) }}>{toast.action.label}</button>
          )}
        </div>
      )}
    </div>
  )
}
