import { all } from './generated.js'

export * from './generated.js'

export interface Icon {
  readonly name: string
  readonly title: string
  readonly category: string
  readonly tags: readonly string[]
  readonly aliases?: readonly string[]
  readonly svg: string
}

export const icons: readonly Icon[] = all

export const getIcon = (name: string): Icon | undefined => icons.find((icon) => icon.name === name)
