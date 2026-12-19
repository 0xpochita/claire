import styles from "./faq-section.module.css";
import { SectionTitle } from "./section-title";

const FAQS = [
  {
    question: "When does Claire launch",
    answer: "Claire is being developed for the BNB Privacy Hackathon and launches in January 2027",
  },
  {
    question: "Does Claire hold user funds",
    answer:
      "No funds are held by Claire because assets remain in each protocol and every transaction is signed by the user",
  },
  {
    question: "Why are transfers between pools not supported",
    answer:
      "A transfer between pools passes through a public step that can link both sides so Claire selects the route before funds enter",
  },
  {
    question: "Which networks are supported",
    answer: "Claire supports Ethereum and BNB Chain and Base and Arc",
  },
  {
    question: "Is the IP address of the user protected",
    answer:
      "Every request made by Claire travels through the Nym mixnet and the routing report lists any request that remains outside it",
  },
];

export function FaqSection() {
  return (
    <section id="faq" className={styles.section} aria-labelledby="faq-title">
      <SectionTitle id="faq-title" eyebrow="FAQ" title="Frequently asked" accent="questions" />
      <div className={styles.list} data-stagger>
        {FAQS.map((item) => (
          <details key={item.question} className={styles.item}>
            <summary className={styles.question}>{item.question}</summary>
            <p className={styles.answer}>{item.answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
