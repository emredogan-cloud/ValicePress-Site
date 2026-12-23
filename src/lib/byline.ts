/**
 * Who a book is by, as a reader should be told.
 *
 * Ten of the old books in our annotated editions have only the annotator in the catalogue;
 * the cover names the old author. "Emre Doğan" alone under a book by Charles Gould would
 * claim his work, so there the line says what ours did.
 */
export function byline({ author, subtitle }: { author: string; subtitle?: string | null }): string {
  return author === "Emre Doğan" && /\bannotated\b/i.test(subtitle ?? "") ? `Annotated by ${author}` : author;
}
