import { getCurrentInstance, onMounted, onBeforeUnmount } from "vue";

const handlers = new Map();
let isListenerRegistered = false;
let messageListener = null;

/**
 * Registra um handler para mensagens NUI no formato `{ Action, Payload }`
 * enviadas via `SendNUIMessage`. Remove-se automaticamente no unmount.
 * @param {string} action
 * @param {(payload: any) => void} callback
 * @returns {() => void} Função para remover o handler manualmente.
 */
export function useNuiEvent(action, callback) {
  const instance = getCurrentInstance();

  const register = () => {
    if (!isListenerRegistered) {
      messageListener = (event) => {
        const { Action, Payload } = event.data ?? {};
        const set = handlers.get(Action);
        if (set?.size) set.forEach((cb) => cb(Payload));
      };
      window.addEventListener("message", messageListener);
      isListenerRegistered = true;
    }
    if (!handlers.has(action)) handlers.set(action, new Set());
    handlers.get(action).add(callback);
  };

  const unregister = () => {
    const set = handlers.get(action);
    if (set) {
      set.delete(callback);
      if (set.size === 0) handlers.delete(action);
    }
    if (isListenerRegistered && handlers.size === 0 && messageListener) {
      window.removeEventListener("message", messageListener);
      isListenerRegistered = false;
      messageListener = null;
    }
  };

  if (instance) {
    onMounted(register, instance);
    onBeforeUnmount(unregister, instance);
  } else {
    register();
  }

  return unregister;
}
