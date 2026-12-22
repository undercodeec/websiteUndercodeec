import type { Metadata } from "next";
import LandingExperience from "./LandingExperience";

export const metadata: Metadata = {
  title: "Soluciones digitales para tu negocio | Undercode",
  description:
    "Diseño web, software empresarial, aplicaciones móviles, marketing digital y hosting. Conoce todo lo que Undercode puede hacer por tu negocio.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/landing" },
};

export default function LandingPage() {
  return <LandingExperience />;
}
