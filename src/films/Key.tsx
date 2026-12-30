import styles from "./film.module.css";
import type { KeyLine } from "./types";

export function Key({ lines }: { lines: readonly KeyLine[] }) {
  return (
    <ul className={styles.key}>
      {lines.map((k) => (
        <li key={k.text}>
          <i style={{ background: k.color }} aria-hidden />
          <b>{k.count}</b>
          <span>{k.text}</span>
        </li>
      ))}
    </ul>
  );
}
