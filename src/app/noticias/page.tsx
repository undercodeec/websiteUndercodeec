import MainLayout from "@/layouts/Main";
import SiteHeader from "@/components/SiteHeader";
import Footer from "@/components/Saas/Footer";

export default function NoticiasPage() {
  return (
    <MainLayout>
      <SiteHeader />
      <main
        className="blog-page style-5 color-5"
        data-primary-page
        style={{ minHeight: '100vh', paddingTop: '96px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      >
        <div className="container">
          <h1 className="mb-30">Noticias</h1>
          <p style={{ color: 'var(--primary-theme-muted-ink)' }}>Próximamente publicaremos novedades y noticias relevantes.</p>
        </div>
      </main>
      <Footer noWave={true} />
    </MainLayout>
  );
}
