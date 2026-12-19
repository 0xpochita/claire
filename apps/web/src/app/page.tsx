import {
  CoverageSection,
  FaqSection,
  Hero,
  LandingMotion,
  ProductBento,
  RoutesMarquee,
  SiteFooter,
  SiteHeader,
  StepsSection,
} from "@/features/landing";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <RoutesMarquee />
        <ProductBento />
        <StepsSection />
        <CoverageSection />
        <FaqSection />
      </main>
      <SiteFooter />
      <LandingMotion />
    </>
  );
}
