import { createContext, useContext } from 'react';

export type ConfirmOptions = {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Destructive action: red confirm button, and focus starts on Cancel so a stray Enter cancels. */
  danger?: boolean;
};

export type PromptOptions = {
  title: string;
  label: string;
  initialValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  cancelLabel?: string;
};

export type DialogApi = {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  prompt: (opts: PromptOptions) => Promise<string | null>;
};

export const DialogContext = createContext<DialogApi | null>(null);

function useDialogs(): DialogApi {
  const api = useContext(DialogContext);
  if (!api) throw new Error('useConfirm/usePrompt must be used inside <DialogProvider>');
  return api;
}

/** In-app replacement for window.confirm. Resolves true on confirm, false on cancel/Esc/backdrop. */
export function useConfirm() {
  return useDialogs().confirm;
}

/** In-app replacement for window.prompt. Resolves the trimmed value, or null when cancelled. */
export function usePrompt() {
  return useDialogs().prompt;
}
