/** Offers a text file to the person: the iPhone's share sheet inside the installed app, a download everywhere else. */
export async function saveFile(name: string, text: string): Promise<void> {
  const file = new File([text], name, { type: 'application/json' })

  // An app opened from the iPhone Home Screen has no download list, so "Save to Files" in the share sheet replaces it.
  const onIphoneHomeScreen = 'standalone' in navigator && navigator.standalone === true
  if (onIphoneHomeScreen && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return // The person closed the sheet.
    }
  }

  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
