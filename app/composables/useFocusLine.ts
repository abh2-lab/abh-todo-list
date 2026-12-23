/** A line found with the search: the note jumps to it when it is open (EditorRoot.vue). */
export interface FocusLine {
  docId: string
  /** What was searched. */
  typed: string
  /** The number of the line among the found lines of this note (0 = the first). */
  nth: number
}

export function useFocusLine() {
  return useState<FocusLine | null>('focus-line', () => null)
}
