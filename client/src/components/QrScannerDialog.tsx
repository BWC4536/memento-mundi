import { useEffect, useRef, useState } from "react";
import { Camera } from "lucide-react";
import ActionButton from "@/components/ui/ActionButton";
import BrandDialog from "@/components/ui/BrandDialog";
import Mascot from "@/components/ui/Mascot";

export default function QrScannerDialog({ onClose, onDetected, onPhoto }: { onClose: () => void; onDetected?: (value: string) => void; onPhoto?: (url: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [manual, setManual] = useState("");
  const [message, setMessage] = useState("Apunta al QR de tu pegatina.");
  const [cameraAvailable, setCameraAvailable] = useState(true);
  const [detected, setDetected] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  useEffect(() => {
    let frame = 0;
    let cancelled = false;
    const stop = () => streamRef.current?.getTracks().forEach((track) => track.stop());
    const start = async () => {
      const BarcodeDetectorCtor = (window as Window & { BarcodeDetector?: new (options?: { formats: string[] }) => { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>> } }).BarcodeDetector;
      if (!BarcodeDetectorCtor || !navigator.mediaDevices?.getUserMedia) { setCameraAvailable(false); setMessage("Este navegador no ofrece lectura QR directa."); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        if (cancelled || !videoRef.current) { stream.getTracks().forEach((track) => track.stop()); return; }
        streamRef.current = stream;
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] });
        const scan = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const result = await detector.detect(videoRef.current);
            const value = result[0]?.rawValue;
            if (value) { setDetected(true); setMessage("QR leído."); stop(); onDetected?.(value); return; }
          } catch { /* El detector puede fallar mientras enfoca; seguimos intentando. */ }
          frame = window.requestAnimationFrame(scan);
        };
        scan();
      } catch { setCameraAvailable(false); setMessage("No se pudo abrir la cámara. Comprueba los permisos o escribe el código."); }
    };
    void start();
    return () => { cancelled = true; window.cancelAnimationFrame(frame); stop(); };
  }, [onDetected]);

  const submitManual = () => { if (manual.trim().length < 3) { setMessage("Escribe un código válido para continuar."); return; } setDetected(true); setMessage("Código recibido."); onDetected?.(manual.trim()); };

  return (
    <BrandDialog open onClose={onClose} title="Escanea tu pegatina">
      <div className="relative mt-4 aspect-[4/3] overflow-hidden rounded-2xl border-2 border-ink bg-ink">
        <video ref={videoRef} muted playsInline className={`h-full w-full object-cover ${cameraAvailable ? "" : "hidden"}`} />
        {photoPreview && <img src={photoPreview} alt="Foto capturada" className="absolute inset-0 h-full w-full object-cover" />}
        {cameraAvailable && <div className="pointer-events-none absolute inset-8 rounded-2xl border-2 border-orange shadow-[0_0_0_999px_rgba(11,33,48,.35)]" />}
        {!cameraAvailable && !photoPreview && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-cream">
            <Mascot name="07-camara" size="sm" mobileSize="sm" />
            <p className="mt-2 text-base font-bold">Sin cámara. Escribe aquí debajo el código de tu pegatina.</p>
          </div>
        )}
        {detected && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-ink/80 text-center text-cream">
            <Mascot name="20-exito-celebracion" size="md" mobileSize="sm" />
            <p className="mt-3 font-display text-2xl">Listo</p>
          </div>
        )}
      </div>
      <p role="status" className="mt-3 text-[1.0625rem] font-semibold leading-snug">{message}</p>
      {onPhoto ? (
        <>
          <input ref={photoRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (!file) return; const url = URL.createObjectURL(file); setPhotoPreview(url); setMessage("Foto capturada."); onPhoto(url); }} />
          <ActionButton variant="secondary" onClick={() => photoRef.current?.click()} icon={<Camera size={17} />} className="mt-3 w-full">Sacar una foto</ActionButton>
        </>
      ) : null}
      <form className="mt-3" onSubmit={(event) => { event.preventDefault(); submitManual(); }}>
        <label htmlFor="qr-code" className="text-base font-bold">Código de la pegatina</label>
        <div className="mt-1 flex gap-2">
          <input id="qr-code" value={manual} onChange={(event) => setManual(event.target.value)} autoComplete="off" className="min-w-0 flex-1 rounded-xl border-2 border-ink bg-card px-3 py-2.5 text-lg font-semibold outline-none focus:ring-4 focus:ring-orange/40" />
          <ActionButton type="submit" className="!px-4">Validar</ActionButton>
        </div>
      </form>
    </BrandDialog>
  );
}
