import MainLayout from "@/layouts/Main";
import SiteHeader from "@/components/SiteHeader";
import LandingEcuador from "@/components/LandingEcuador/LandingEcuador";
import ServiciosPrimaryFooter from "@/components/Servicios/ServiciosPrimaryFooter";
import styles from "./EcuadorPage.module.css";

export default function EcuadorPage() {
  return (
    <MainLayout>
      <div className={styles.page} data-ec-page data-primary-page>
        <SiteHeader />
        <LandingEcuador />
        <ServiciosPrimaryFooter />
      </div>
    </MainLayout>
  );
}
