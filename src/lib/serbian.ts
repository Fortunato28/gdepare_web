// Serbian Cyrillic -> Latin, the same fixed mapping as the Android app (SerbianScript).
const MAP: Record<string, string> = {
  А: 'A', Б: 'B', В: 'V', Г: 'G', Д: 'D', Ђ: 'Đ', Е: 'E', Ж: 'Ž', З: 'Z', И: 'I', Ј: 'J', К: 'K', Л: 'L', Љ: 'Lj',
  М: 'M', Н: 'N', Њ: 'Nj', О: 'O', П: 'P', Р: 'R', С: 'S', Т: 'T', Ћ: 'Ć', У: 'U', Ф: 'F', Х: 'H', Ц: 'C', Ч: 'Č',
  Џ: 'Dž', Ш: 'Š',
}

export function toLatin(s: string): string {
  let out = ''
  const chars = [...s]
  chars.forEach((c, i) => {
    const upper = c.toUpperCase()
    const latin = MAP[upper]
    if (!latin) out += c
    else if (c !== upper) out += latin.toLowerCase()
    else if (latin.length === 2) {
      const next = chars[i + 1]
      out += next && next !== next.toLowerCase() ? latin.toUpperCase() : latin
    } else out += latin
  })
  return out
}

/** Name used for category rules (ItemNames.normalize): Latin, lower case, single spaces. */
export function normalizeName(name: string): string {
  return toLatin(name).toLowerCase().replace(/\s+/g, ' ').trim()
}
