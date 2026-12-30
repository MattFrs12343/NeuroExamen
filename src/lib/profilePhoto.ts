export async function prepareProfilePhoto(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 10 * 1024 * 1024) {
    throw new Error('Invalid profile photo');
  }

  // Production permits data: images, while its image policy blocks blob: URLs.
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string'
      ? resolve(reader.result)
      : reject(new Error('Invalid profile photo'));
    reader.onerror = () => reject(reader.error);
    reader.onabort = () => reject(new Error('Photo read interrupted'));
    reader.readAsDataURL(file);
  });
  const image = new Image();
  image.src = url;
  await image.decode();

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas unavailable');

  const side = Math.min(image.naturalWidth, image.naturalHeight);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, 256, 256);
  context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
  return canvas.toDataURL('image/jpeg', 0.82);
}
