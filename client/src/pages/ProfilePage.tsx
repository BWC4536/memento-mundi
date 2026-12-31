import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import ProfileForm, { type ProfileFormHandle } from "@/components/profile/ProfileForm";
import ProfileIdentity, { Passport } from "@/components/profile/ProfileIdentity";
import RewardsSection from "@/components/profile/RewardsSection";
import { AccountSection, AppSection, LegalSection, PrivacySection } from "@/components/profile/SettingsSections";
import StickersSection from "@/components/profile/StickersSection";
import SiteFooter from "@/components/SiteFooter";
import ActionButton from "@/components/ui/ActionButton";
import EmptyState from "@/components/ui/EmptyState";
import Mascot from "@/components/ui/Mascot";
import PageTitle from "@/components/ui/PageTitle";
import { useSharedScrapbookLibrary } from "@/contexts/ScrapbookLibraryContext";
import { useAppAuth } from "@/hooks/useAppAuth";
import { useProfile } from "@/hooks/useProfile";
import { preferencesStore } from "@/lib/app-preferences";
import { consent } from "@/lib/cookie-consent";
import { buildDataExport, clearLocalUserData, downloadJson } from "@/lib/data-export";

type NavItem = { id: string; label: string };

const SIGNED_IN_NAV: NavItem[] = [
  { id: "perfil", label: "Datos" },
  { id: "recompensas", label: "Recompensas" },
  { id: "pegatinas", label: "Pegatinas" },
  { id: "privacidad", label: "Privacidad" },
  { id: "cuenta", label: "Cuenta" },
  { id: "app", label: "Preferencias" },
  { id: "legal", label: "Legal" },
];
const GUEST_NAV: NavItem[] = [
  { id: "app", label: "Preferencias" },
  { id: "legal", label: "Legal" },
];

const prefersReducedMotion = () => preferencesStore.get().reduceMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function scrollToSection(id: string) {
  const element = document.getElementById(id);
  if (!element) return;
  element.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
  window.history.replaceState(null, "", `#${id}`);
}

/** Resalta en la navegación la sección visible. */
function useActiveSection(ids: string[], ready: boolean) {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    if (!ready || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (visible) setActive(visible.target.id);
      },
      { rootMargin: "-30% 0px -60% 0px" },
    );
    ids.forEach((id) => {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    });
    return () => observer.disconnect();
  }, [ids, ready]);
  return active;
}

function SectionNav({ items, active, onSelect }: { items: NavItem[]; active: string; onSelect: (id: string) => void }) {
  return (
    <nav aria-label="Secciones del perfil" className="sticky top-[env(safe-area-inset-top)] z-30 -mx-4 bg-[#EAE7DA] px-4 py-2 sm:-mx-8 sm:px-8 lg:top-8 lg:mx-0 lg:self-start lg:bg-transparent lg:p-0">
      <ul className="flex gap-1 overflow-x-auto p-1 [scrollbar-width:none] lg:flex-col">
        {items.map((item) => (
          <li key={item.id} className="shrink-0">
            <a
              href={`#${item.id}`}
              aria-current={active === item.id ? "true" : undefined}
              onClick={(event) => {
                event.preventDefault();
                onSelect(item.id);
              }}
              className={`flex min-h-11 items-center px-2 text-[1.0625rem] underline-offset-8 focus-visible:!outline-ink ${active === item.id ? "font-bold underline decoration-[3px]" : "font-semibold text-ink/75 decoration-2 hover:underline"}`}
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default function ProfilePage() {
  const auth = useAppAuth();
  const [, setLocation] = useLocation();
  const library = useSharedScrapbookLibrary();
  const controller = useProfile(auth.isAuthenticated ? auth.user : null, auth.provider);
  const { bundle } = controller;
  const formRef = useRef<ProfileFormHandle>(null);
  // La edición de datos empieza plegada: solo se despliega con su botón o con "Editar perfil".
  const [editOpen, setEditOpen] = useState(false);

  const signedIn = auth.isAuthenticated && !!auth.user;
  const navItems = signedIn ? SIGNED_IN_NAV : GUEST_NAV;
  const ids = useMemo(() => navItems.map((item) => item.id), [navItems]);
  const ready = !auth.loading && (!signedIn || !!bundle);
  const active = useActiveSection(ids, ready);

  useEffect(() => {
    document.title = "Perfil · Memento Mundi";
  }, []);

  // Enlaces directos (p. ej. /perfil#legal desde las páginas legales).
  useEffect(() => {
    if (!ready) return;
    const hash = window.location.hash.slice(1);
    if (hash === "perfil") setEditOpen(true);
    if (hash && ids.includes(hash)) window.requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ block: "start" }));
  }, [ids, ready]);

  const exportData = useCallback(() => {
    if (!bundle || !auth.user) return;
    const data = buildDataExport({
      user: auth.user,
      provider: auth.provider,
      bundle,
      scrapbooks: library.scrapbooks,
      cookieConsent: consent.get(),
      preferences: preferencesStore.get(),
    });
    downloadJson(data, `memento-mundi-mis-datos-${new Date().toISOString().slice(0, 10)}.json`);
    toast.success("Descarga preparada.");
  }, [auth.provider, auth.user, bundle, library.scrapbooks]);

  const signOut = async (scope: "local" | "global" = "local") => {
    await auth.signOut(scope);
    setLocation("/");
    toast.success(scope === "global" ? "Sesión cerrada en todos los dispositivos." : "Sesión cerrada.");
  };

  const deleteAccount = async () => {
    const result = await controller.deleteAccount();
    if (!result.ok) {
      toast.error(result.message);
      return false;
    }
    await library.clearDrafts();
    clearLocalUserData(undefined, auth.user?.id);
    await auth.signOut();
    setLocation("/");
    toast.success("Tu cuenta se ha eliminado. Gracias por viajar con nosotros.");
    return true;
  };

  const editProfile = () => {
    setEditOpen(true);
    scrollToSection("perfil");
    window.setTimeout(() => formRef.current?.focus(), prefersReducedMotion() ? 0 : 450);
  };

  const shell = (content: React.ReactNode) => (
    <main className="min-h-screen overflow-x-clip bg-[#EAE7DA] pt-24 sm:pt-28">
      <div className="mx-auto max-w-7xl px-4 pb-8 sm:px-8 lg:px-12">{content}</div>
      <SiteFooter />
    </main>
  );

  // Sin perfil y sin error todavía = cargando (evita un parpadeo de error al terminar la sesión de cargar).
  if (auth.loading || (signedIn && !bundle && (controller.loading || !controller.error))) {
    return shell(
      <div className="min-h-[60vh]" aria-busy="true">
        <PageTitle lines={["Tu perfil"]}>
          <p className="flex items-center gap-3" role="status">
            <Loader2 className="animate-spin" size={22} aria-hidden /> Cargando tu perfil…
          </p>
        </PageTitle>
      </div>,
    );
  }

  const settingsColumn = (sections: React.ReactNode) => (
    // En móvil es un bloque (la barra sticky recorre todas las secciones); en escritorio, rejilla con índice lateral.
    <div className="mt-8 lg:mt-16 lg:grid lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-12">
      <SectionNav items={navItems} active={active} onSelect={(id) => (id === "perfil" ? editProfile() : scrollToSection(id))} />
      <div className="mt-6 min-w-0 lg:mt-0">{sections}</div>
    </div>
  );

  if (!signedIn) {
    return shell(
      <>
        <section aria-label="Tu pasaporte">
          <Passport
            left={
              <>
                <div className="flex items-end gap-4 sm:gap-6">
                  <span className="flex aspect-[4/5] w-28 shrink-0 -rotate-2 items-center justify-center rounded-lg border-2 border-dashed border-ink/50 p-2 sm:w-36">
                    <Mascot name="03b-perfil-usuario" size="sm" priority />
                  </span>
                  <p className="pb-1 text-[1.0625rem] font-medium leading-snug text-ink/75">Aquí van tu foto, tu nombre y tu biografía.</p>
                </div>
                <PageTitle lines={["Tu", "pasaporte"]} className="mt-6" />
              </>
            }
            right={
              <div className="flex h-full flex-col items-start justify-center gap-5">
                <p className="reading">Entra para rellenarlo: edita tus datos, consulta tus pegatinas y consigue recompensas por compartir tus viajes.</p>
                <ActionButton onClick={auth.openLogin}>Iniciar sesión</ActionButton>
              </div>
            }
          />
        </section>
        {settingsColumn(
          <>
            <AppSection />
            <LegalSection />
          </>,
        )}
      </>,
    );
  }

  if (!bundle) {
    return shell(
      <>
        <PageTitle lines={["Tu perfil"]} />
        <EmptyState
          mascot="24-offline-sin-wifi"
          mascotAlt="Sin conexión"
          title="No pudimos cargar tu perfil."
          description={controller.error ?? "Revisa tu conexión e inténtalo de nuevo."}
          action={{ label: "Reintentar", onClick: () => void controller.reload() }}
          secondaryAction={{ label: "Cerrar sesión", onClick: () => void signOut() }}
        />
        {settingsColumn(<LegalSection />)}
      </>,
    );
  }

  const { profile } = bundle;

  return shell(
    <>
      <ProfileIdentity profile={profile} stickers={bundle.stickers} scrapbooks={library.scrapbooks.length} onEdit={editProfile} onScan={() => setLocation("/?scan=1")} />
      {settingsColumn(
        <>
          <ProfileForm ref={formRef} profile={profile} controller={controller} open={editOpen} onToggle={() => setEditOpen((value) => !value)} />
          <RewardsSection points={profile.ugcPoints} claims={bundle.claims} controller={controller} />
          <StickersSection stickers={bundle.stickers} />
          <PrivacySection
            isPrivate={profile.isPrivate}
            settings={bundle.settings}
            features={bundle.features}
            onPrivateChange={async (isPrivate) => {
              const result = await controller.saveProfile({ isPrivate });
              if (!result.ok) toast.error(result.message);
              return result.ok;
            }}
            onSettingsChange={async (settings) => {
              const result = await controller.saveSettings(settings);
              if (!result.ok) toast.error(result.message);
              return result.ok;
            }}
          />
          <AccountSection
            email={auth.user?.email ?? null}
            canSignOutEverywhere={auth.provider === "supabase"}
            onSignOut={() => signOut("local")}
            onSignOutEverywhere={() => signOut("global")}
            onExport={exportData}
            onDelete={deleteAccount}
          />
          <AppSection />
          <LegalSection />
        </>,
      )}
    </>,
  );
}
