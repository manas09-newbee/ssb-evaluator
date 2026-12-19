import { createContext, useContext } from "react";

export const ToastContext = createContext({
  showToast: () => {},
  dismissToast: () => {},
  toast: {
    success: () => {},
    error: () => {},
    warning: () => {},
    info: () => {},
  },
});

export function useToast() {
  return useContext(ToastContext);
}
