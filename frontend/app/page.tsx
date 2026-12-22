import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { LandingContent } from "@/components/landing/landing-content";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Navbar />
      <LandingContent />
      <Footer />
    </div>
  );
}
