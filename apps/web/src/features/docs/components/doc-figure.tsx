import Image from "next/image";

import type { DocFigure as DocFigureData } from "../types";
import styles from "./doc-figure.module.css";

const WIDTH = 2880;
const HEIGHT = 2000;

type DocFigureProps = {
  figure: DocFigureData;
  priority?: boolean;
};

export function DocFigure({ figure, priority = false }: DocFigureProps) {
  return (
    <figure className={styles.figure}>
      <div className={styles.backdrop}>
        <Image
          src={figure.src}
          alt={figure.alt}
          width={WIDTH}
          height={HEIGHT}
          sizes="(max-width: 860px) 100vw, 720px"
          priority={priority}
          className={styles.image}
        />
      </div>
      <figcaption className={styles.caption}>{figure.caption}</figcaption>
    </figure>
  );
}
