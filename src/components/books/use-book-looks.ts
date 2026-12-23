import { useCallback, useEffect, useRef, useState } from "react";

import { BOOK_LOOKS, type BookLooks } from "@/lib/book-look";
import { wantsLessData, whenQuiet } from "@/lib/when-quiet";

/**
 * The pictures of the quick look at a book, on a page with many books: asked for once the
 * page has settled, at the latest with the first book opened (`fetchLooks`).
 */
export function useBookLooks(): { looks: BookLooks | undefined; fetchLooks: () => void } {
  const [looks, setLooks] = useState<BookLooks>();
  const asked = useRef(false);
  const fetchLooks = useCallback(() => {
    if (asked.current) return;
    asked.current = true;
    fetch(BOOK_LOOKS)
      .then((res) => (res.ok ? (res.json() as Promise<BookLooks>) : Promise.reject(new Error(`${res.status}`))))
      .then(setLooks)
      // Without them the look has the cover, the editions and the way to buy. The next book asks again.
      .catch(() => {
        asked.current = false;
      });
  }, []);
  useEffect(() => whenQuiet(() => !wantsLessData() && fetchLooks()), [fetchLooks]);
  return { looks, fetchLooks };
}
