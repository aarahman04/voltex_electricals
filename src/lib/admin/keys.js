// ⌘ on a Mac, Ctrl on Windows.
const isMac = /mac/i.test(navigator.userAgentData?.platform ?? navigator.platform ?? "");
export const keyName = (key) => (isMac ? `⌘${key}` : `Ctrl ${key}`);
export const isCommand = (event, key) => (isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === key;
