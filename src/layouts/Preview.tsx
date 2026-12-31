"use client";

import { useEffect, ReactNode } from "react";
import Script from "next/script";
import initScrollAnimations from "@/common/initScrollAnimations";
import SiteHeader from "@/components/SiteHeader";

interface PreviewLayoutProps {
  children: ReactNode;
}

const PreviewLayout = ({ children }: PreviewLayoutProps) => {
  useEffect(() => {
    initScrollAnimations();
  }, []);

  return (
    <>
      <link rel="stylesheet" href="/landing-preview/css/preview-style.css" />
      <Script src="/assets/js/lib/bootstrap.bundle.min.js" strategy="afterInteractive" />
      <SiteHeader />
      <main>{children}</main>
    </>
  );
};

export default PreviewLayout;
