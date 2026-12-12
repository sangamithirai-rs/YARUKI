export function getSubjectHue(name: string): number {
  let hue = 0

  for (const character of name) {
    hue = (hue * 31 + character.charCodeAt(0)) % 360
  }

  return hue
}
