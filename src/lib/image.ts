/**
 * Réduit une photo avant l'envoi : 1600 px au plus grand côté, JPEG.
 * Une photo de téléphone passe de 3–8 Mo à 200–500 Ko, ce qui compte avec un forfait mobile.
 * Si le navigateur ne sait pas la décoder, on envoie l'originale (le serveur jugera du format).
 */
export async function shrinkPhoto(file: Blob, maxSide = 1600, quality = 0.8): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    return blob && blob.size < file.size ? blob : file
  } catch {
    return file
  }
}
