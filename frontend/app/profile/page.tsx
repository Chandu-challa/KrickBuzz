import type { Metadata } from "next";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { ProfileDashboard } from "@/components/profile/profile-dashboard";

export const metadata: Metadata = {
  title: "My Profile & Prediction History — KRIKBUZZ LIVE",
  description:
    "View your past over predictions, 6/10/15/20-over milestone picks, accuracy, and total winning points.",
};

export default function ProfilePage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Navbar />
      <main className="flex-1">
        <ProfileDashboard />
      </main>
      <Footer />
    </div>
  );
}
