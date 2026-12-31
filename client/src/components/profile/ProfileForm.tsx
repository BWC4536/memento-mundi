import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import ActionButton from "@/components/ui/ActionButton";
import type { ProfileController } from "@/hooks/useProfile";
import { IMAGE_INPUT_ACCEPT } from "@/lib/image-upload";
import { draftFromProfile, isDraftDirty, LIMITS, validateDraft, type DraftErrors, type Profile, type ProfileDraft } from "@/lib/profile";
import { Avatar, Field, Section } from "./ProfileUi";

export type ProfileFormHandle = { focus: () => void };

/** Edición de datos de perfil y redes sociales. */
const ProfileForm = forwardRef<ProfileFormHandle, { profile: Profile; controller: ProfileController; open: boolean; onToggle: () => void }>(function ProfileForm({ profile, controller, open, onToggle }, ref) {
  const [draft, setDraft] = useState<ProfileDraft>(() => draftFromProfile(profile));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [saving, setSaving] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({ focus: () => nameRef.current?.focus({ preventScroll: true }) }), []);

  // Si el perfil cambia desde fuera (p. ej. al recargar) y no hay cambios sin guardar, lo reflejamos.
  const dirty = isDraftDirty(draft, profile);
  useEffect(() => {
    if (!dirty) setDraft(draftFromProfile(profile));
  }, [profile]);

  const update = (key: keyof ProfileDraft) => (value: string) => {
    setDraft((current) => ({ ...current, [key]: value }));
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const save = async () => {
    const result = validateDraft(draft);
    if (!result.ok) {
      setErrors(result.errors);
      toast.error("Revisa los campos marcados.");
      return;
    }
    setSaving(true);
    const saved = await controller.saveProfile(result.update);
    setSaving(false);
    if (saved.ok) {
      setDraft(draftFromProfile(saved.value));
      setErrors({});
      toast.success("Perfil guardado.");
    } else if (/usuario/i.test(saved.message)) {
      setErrors({ username: saved.message });
    } else toast.error(saved.message);
  };

  const pickAvatar = async (file: File | undefined) => {
    if (!file) return;
    setAvatarBusy(true);
    const result = await controller.uploadAvatar(file);
    setAvatarBusy(false);
    if (fileRef.current) fileRef.current.value = "";
    if (result.ok) toast.success("Foto actualizada.");
    else toast.error(result.message);
  };

  const removeAvatar = async () => {
    setAvatarBusy(true);
    const result = await controller.removeAvatar();
    setAvatarBusy(false);
    if (!result.ok) toast.error(result.message);
  };

  return (
    <Section id="perfil" title="Datos" description="Tu nombre, tu foto, tu biografía y tu web aparecen en tu perfil de la comunidad. Tu email nunca se muestra." collapsible={{ open, onToggle }}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
        className="space-y-5"
      >
        <div className="flex flex-col gap-4 min-[420px]:flex-row min-[420px]:items-center min-[420px]:gap-6">
          <div className="relative w-fit">
            <Avatar name={draft.displayName || profile.displayName} url={profile.avatarUrl} size={96} />
            {avatarBusy ? (
              <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-ink/50 text-cream">
                <Loader2 size={20} className="animate-spin" aria-label="Subiendo foto" />
              </span>
            ) : null}
          </div>
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <input ref={fileRef} type="file" accept={IMAGE_INPUT_ACCEPT} className="sr-only" id="avatar-input" onChange={(event) => void pickAvatar(event.target.files?.[0])} />
            <ActionButton variant="secondary" disabled={avatarBusy} onClick={() => fileRef.current?.click()}>
              {profile.avatarUrl ? "Cambiar foto" : "Subir foto"}
            </ActionButton>
            {profile.avatarUrl ? (
              <ActionButton variant="quiet" disabled={avatarBusy} onClick={() => void removeAvatar()}>
                Quitar foto
              </ActionButton>
            ) : null}
            <p className="w-full text-base font-medium text-ink/75">JPG, PNG, WEBP o HEIC. La recortamos a 512 px.</p>
          </div>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <Field inputRef={nameRef} id="profile-name" label="Nombre" value={draft.displayName} onChange={update("displayName")} error={errors.displayName} autoComplete="name" maxLength={LIMITS.displayName + 10} placeholder="Cómo quieres que te llamen" counter={{ value: draft.displayName.trim().length, max: LIMITS.displayName }} />
          <Field id="profile-username" label="Usuario" prefix="@" value={draft.username} onChange={(value) => update("username")(value.toLowerCase())} error={errors.username} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={LIMITS.username + 1} placeholder="tu.usuario" hint="Minúsculas, números, punto y guion bajo." />
        </div>

        <Field id="profile-bio" label="Biografía" multiline value={draft.bio} onChange={update("bio")} error={errors.bio} placeholder="Viajes lentos, cuadernos llenos y mapas doblados." counter={{ value: draft.bio.trim().length, max: LIMITS.bio }} />

        <fieldset>
          <legend className="text-[1.1875rem] font-bold">Redes sociales</legend>
          <div className="mt-3 grid gap-5 md:grid-cols-3">
            <Field id="profile-instagram" label="Instagram" prefix="@" value={draft.instagram} onChange={update("instagram")} error={errors.instagram} autoCapitalize="none" spellCheck={false} placeholder="usuario" />
            <Field id="profile-tiktok" label="TikTok" prefix="@" value={draft.tiktok} onChange={update("tiktok")} error={errors.tiktok} autoCapitalize="none" spellCheck={false} placeholder="usuario" />
            <Field id="profile-website" label="Web" type="url" inputMode="url" value={draft.website} onChange={update("website")} error={errors.website} autoCapitalize="none" spellCheck={false} placeholder="tudominio.com" />
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <ActionButton type="submit" disabled={!dirty || saving} icon={saving ? <Loader2 size={16} className="animate-spin" /> : undefined}>
            Guardar cambios
          </ActionButton>
          <ActionButton variant="secondary" disabled={!dirty || saving} onClick={() => { setDraft(draftFromProfile(profile)); setErrors({}); }}>
            Descartar
          </ActionButton>
          {dirty ? <p className="text-base font-semibold text-ink/75" role="status">Tienes cambios sin guardar.</p> : null}
        </div>
      </form>
    </Section>
  );
});

export default ProfileForm;
