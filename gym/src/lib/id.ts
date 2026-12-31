/** crypto.randomUUID needs https, so it is missing when a phone opens the dev server over Wi-Fi. */
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
