/** iPhones and iPads. A new iPad says it is a Mac, but no Mac has a touch screen. */
const isIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1)

/** Gives the user a file to keep. False when they closed the share menu without saving it. */
export async function saveFile(file: File): Promise<boolean> {
  // An installed iPhone app has no downloads, so use the share menu, which has "Save to Files".
  if (isIos() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return true
    } catch (error) {
      if ((error as Error).name === 'AbortError') return false
      console.error(error)
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  // The download reads from this address, so give it time to finish.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}
