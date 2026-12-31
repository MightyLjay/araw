import type { BodyType, SkinTone } from '../types'

type ModelUrls = { body: string; details: string; skins: Record<SkinTone, string> }

/** They are in Araw's public/gym-body, beside the folder that this script is built into. */
const at = (name: string) => new URL(/* @vite-ignore */ `../gym-body/${name}`, import.meta.url).href

const urlsOf = (type: BodyType): ModelUrls => ({
  body: at(`body-${type}.glb`),
  details: at(`details-${type}.webp`),
  skins: { light: at(`skin-${type}-light.webp`), medium: at(`skin-${type}-medium.webp`), dark: at(`skin-${type}-dark.webp`) },
})

/** The files behind the 3D person. Only the body and skin that are in use are downloaded. */
export const MODEL_URLS: Record<BodyType, ModelUrls> = { male: urlsOf('male'), female: urlsOf('female') }
