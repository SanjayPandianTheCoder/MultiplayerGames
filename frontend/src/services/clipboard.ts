import { toast } from 'sonner'
import { showError } from '../api/client'

export async function copyText(text: string, successMessage: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(successMessage)
  } catch (error) {
    showError(error)
  }
}
