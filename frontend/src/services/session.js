// Watch same-tab sign-in/out and cross-tab changes without polling local storage.
export function watchSession(onChange) {
  let token = localStorage.getItem("token");
  const sync = () => {
    const next = localStorage.getItem("token");
    if (next !== token) {
      token = next;
      onChange();
    }
  };
  const events = ["kc-session", "storage", "pageshow", "focus"];
  events.forEach((name) => window.addEventListener(name, sync));
  return () => events.forEach((name) => window.removeEventListener(name, sync));
}
