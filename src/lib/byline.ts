/**
 * Who a book is by, as a reader should be told.
 *
 * Ten of the old books in our annotated editions have only the annotator in the catalogue;
 * the cover names the old author. "Emre Doğan" alone under a book by Charles Gould would
 * claim his work, so there the line says what ours did.
 */
const annotatedByUs = (author: string | undefined, subtitle?: string | null) => author === "Emre Doğan" && /\bannotated\b/i.test(subtitle ?? "");

export function byline({ author, subtitle }: { author: string; subtitle?: string | null }): string {
  return annotatedByUs(author, subtitle) ? `Annotated by ${author}` : author;
}

/** The same question for a page that links the names. */
export function isAnnotated({ authors, subtitle }: { authors: readonly { name: string }[]; subtitle?: string | null }): boolean {
  return authors.length === 1 && annotatedByUs(authors[0]?.name, subtitle);
}
