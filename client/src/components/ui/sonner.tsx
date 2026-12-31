import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";

const TOAST_BOTTOM = "calc(max(0.75rem, env(safe-area-inset-bottom)) + 5.25rem)";

const BRAND_FONT = "'Cormorant Garamond', Georgia, serif";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      style={
        {
          "--normal-bg": "#EAE7DA",
          "--normal-text": "#0B2130",
          "--normal-border": "#0B2130",
          "--border-radius": "1rem",
        } as React.CSSProperties
      }
      // Por encima de la barra de navegación (y de las herramientas del editor en el móvil).
      offset={{ bottom: TOAST_BOTTOM }}
      mobileOffset={{ bottom: TOAST_BOTTOM }}
      toastOptions={{
        style: { borderWidth: 2, boxShadow: "4px 4px 0 #0B2130", fontFamily: BRAND_FONT, fontSize: 17, fontWeight: 600, lineHeight: 1.35 },
        actionButtonStyle: { background: "#FA9223", color: "#0B2130", border: "2px solid #0B2130", borderRadius: 12, minHeight: 44, padding: "0 14px", fontFamily: BRAND_FONT, fontSize: 16, fontWeight: 700 },
      }}
      {...props}
    />
  );
};

export { Toaster };
