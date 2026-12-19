"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText);

function all<T extends Element = HTMLElement>(selector: string) {
  return gsap.utils.toArray<T>(selector);
}

function animateReveals() {
  all("[data-fade]").forEach((element) => {
    gsap.from(element, {
      autoAlpha: 0,
      y: 24,
      duration: 0.9,
      ease: "power3.out",
      scrollTrigger: { trigger: element, start: "top 88%" },
    });
  });

  all("[data-stagger]").forEach((element) => {
    gsap.from(element.children, {
      autoAlpha: 0,
      y: 24,
      duration: 0.8,
      ease: "power3.out",
      stagger: 0.07,
      scrollTrigger: { trigger: element, start: "top 85%" },
    });
  });

  all("[data-split]").forEach((element) => {
    const split = SplitText.create(element, { type: "lines", mask: "lines" });
    gsap.from(split.lines, {
      yPercent: 105,
      duration: 1,
      ease: "expo.out",
      stagger: 0.08,
      scrollTrigger: { trigger: element, start: "top 88%" },
    });
  });
}

export function LandingMotion() {
  useGSAP(() => {
    const media = gsap.matchMedia();

    media.add("(prefers-reduced-motion: no-preference)", () => {
      animateReveals();
    });

    return () => media.revert();
  });

  return null;
}
