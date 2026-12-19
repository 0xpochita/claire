import { docHref, getPageGroups } from "../services/navigation";
import { DocsMenu } from "./docs-menu";
import { DocsNavLink } from "./docs-nav-link";
import styles from "./docs-sidebar.module.css";

export function DocsSidebar() {
  return (
    <DocsMenu>
      <nav className={styles.nav} aria-label="Documentation">
        {getPageGroups().map(({ group, pages }) => (
          <div key={group} className={styles.group}>
            <p className={styles.groupTitle}>{group}</p>
            <ul>
              {pages.map((page) => (
                <li key={page.slug}>
                  <DocsNavLink href={docHref(page)} label={page.title} />
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className={styles.footer}>
          <p className={styles.groupTitle}>For AI agents</p>
          <a href="/llms.txt" className={styles.footerLink}>
            llms.txt
          </a>
          <a href="/llms-full.txt" className={styles.footerLink}>
            llms-full.txt
          </a>
        </div>
      </nav>
    </DocsMenu>
  );
}
