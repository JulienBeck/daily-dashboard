import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

export interface Sealer {
  seal(plain: string, owner: string): string
  open(sealed: string, owner: string): string
}

const VERSION = 'v1'
const ALGORITHM = 'aes-256-gcm'

export function createSealer(secret: string): Sealer {
  if (secret.trim().length < 32) throw new Error('SETTINGS_KEY braucht mindestens 32 Zeichen')
  const key = createHash('sha256').update(secret.trim()).digest()
  return {
    seal(plain, owner) {
      const iv = randomBytes(12)
      const cipher = createCipheriv(ALGORITHM, key, iv)
      cipher.setAAD(Buffer.from(owner.toLowerCase()))
      const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
      return [VERSION, iv, cipher.getAuthTag(), body].map((part) => (typeof part === 'string' ? part : part.toString('base64'))).join(':')
    },
    open(sealed, owner) {
      const [version, iv, tag, body] = sealed.split(':')
      if (version !== VERSION || !iv || !tag || body == null) throw new Error('Unbekanntes Token-Format')
      const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'base64'))
      decipher.setAAD(Buffer.from(owner.toLowerCase()))
      decipher.setAuthTag(Buffer.from(tag, 'base64'))
      return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8')
    },
  }
}
