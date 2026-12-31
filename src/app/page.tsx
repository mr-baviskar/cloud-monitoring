import { FeatureGrid } from "@/components/landing/feature-grid";
import { FinalCta } from "@/components/landing/final-cta";
import { Hero } from "@/components/landing/hero";
import { ScrollStory } from "@/components/landing/scroll-story";
import { StatsBand } from "@/components/landing/stats-band";

export default function LandingPage() {
  return (
    <div className="relative overflow-x-clip">
      <Hero />
      <ScrollStory />
      <FeatureGrid />
      <StatsBand />
      <FinalCta />
    </div>
  );
}
