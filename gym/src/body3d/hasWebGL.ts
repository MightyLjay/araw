/** Checks for 3D support up front, because a failed canvas can't explain itself to the user. */
export function hasWebGL(): boolean {
  try {
    const context = document.createElement('canvas').getContext('webgl2')
    // Browsers allow only a few live contexts, so give this one back.
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return context !== null
  } catch {
    return false
  }
}
