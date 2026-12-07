export function cropToCanvas(file, max, aspect) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      let sw = img.width, sh = img.height
      if (sw / sh > aspect) sw = sh * aspect
      else sh = sw / aspect
      const c = document.createElement('canvas')
      c.width = Math.round(Math.min(max, sw))
      c.height = Math.round(c.width / aspect)
      c.getContext('2d').drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, c.width, c.height)
      URL.revokeObjectURL(img.src)
      resolve(c)
    }
    img.onerror = () => reject(new Error('Arquivo de imagem inválido'))
    img.src = URL.createObjectURL(file)
  })
}
