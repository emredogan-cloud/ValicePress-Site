import styles from "./layer-view.module.css";

/**
 * The number behind a product, a shade off its ground. It is an ornament: the same number
 * is said in words under the product, so here it is drawn by the style sheet and left out
 * of what is read aloud, selected or searched.
 */
export function Letters({ of }: { of: readonly [number: string, word: string] }) {
  return (
    <p className={styles.letters} aria-hidden="true">
      {of.map((say) => (
        <span key={say} data-say={say} />
      ))}
    </p>
  );
}
