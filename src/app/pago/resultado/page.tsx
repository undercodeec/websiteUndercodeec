'use client';

import React from 'react';
import MainLayout from "@/layouts/Main";
import SiteHeader from "@/components/SiteHeader";

export default function PaymentResultPage() {
  return (
    <MainLayout>
      <SiteHeader />
      <main
        data-primary-page
        style={{ minHeight: '100vh', paddingTop: '96px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        <div className="container text-center">
          <h1 className="mb-30">Resultado del Pago</h1>
          <p style={{ color: 'var(--primary-theme-muted-ink)' }}>Procesando tu transacción. Por favor espera un momento.</p>
        </div>
      </main>
    </MainLayout>
  );
}
