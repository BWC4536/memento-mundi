/**
 * Scrapbooks y composiciones en Supabase.
 *
 * - Las fotos se suben al bucket privado `scrapbook-media`; la base de datos solo
 *   guarda una referencia `storage://scrapbook-media/<ruta>` y sus metadatos.
 * - Al cargar, las referencias se convierten en URLs firmadas (válidas 7 días).
 * - Los permisos los imponen las políticas RLS (migración 002) con el token del usuario.
 */
import { ensureUuidIds, createElementId, sortByZ, type CanvasElement, type ScrapbookComposition } from "../composition";
import { compositionFingerprint, ensureAssetIds, needsUpload } from "../composition-fingerprint";
import type { Scrapbook, ScrapbookMember } from "../scrapbooks";
import { buildAssetStoragePath, compositionToRows, rowsToComposition, SCRAPBOOK_MEDIA_BUCKET, type ScrapbookElementRow, type ScrapbookPageRow } from "../supabase-composition";
import { SupabaseError, type SupabaseClient } from "./client";

export const STORAGE_REF_PREFIX = `storage://${SCRAPBOOK_MEDIA_BUCKET}/`;
export const SIGNED_URL_TTL_SECONDS = 60 * 60 * 24 * 7;

export const toStorageRef = (path: string) => `${STORAGE_REF_PREFIX}${path}`;
export const storagePathFromRef = (value: string | null | undefined) => (value?.startsWith(STORAGE_REF_PREFIX) ? value.slice(STORAGE_REF_PREFIX.length) : null);

/** Fecha de una página recién creada cuyo primer guardado no ha terminado: todavía no es una versión de nadie. */
export const UNFINISHED_VERSION_MS = 0;
const REQUEST_TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS = 180_000;

/** La nube tiene otra versión distinta de aquella sobre la que se editó. No se ha escrito nada encima. */
export class ConflictError extends SupabaseError {
  constructor(readonly remote: ScrapbookComposition) {
    super("Este álbum ha cambiado en otro dispositivo.", 409, "conflict");
    this.name = "ConflictError";
  }
}

export type SaveOptions = {
  /** Versión (`updatedAt` de la nube) sobre la que se editó; null si no existía. Sin este dato no se comprueba nada. */
  base?: string | null;
  /** Huellas de intentos anteriores: si la nube tiene una de ellas, el cambio es nuestro. */
  attempts?: string[];
};

const PALETTES = ["bg-[#d7dfd6]", "bg-[#e7d8c2]", "bg-[#d8e2dc]", "bg-[#f2c5a0]"];

/** Portada provisional para scrapbooks sin fotos todavía. */
export const EMPTY_COVER =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#EAE7DA"/><g fill="none" stroke="#0B2130" stroke-opacity=".12" stroke-width="2">${Array.from({ length: 9 }, (_, i) => `<line x1="0" y1="${i * 34 + 20}" x2="400" y2="${i * 34 + 20}"/>`).join("")}</g><path d="M200 102c4 31 14 41 45 45-31 4-41 14-45 45-4-31-14-41-45-45 31-4 41-14 45-45z" fill="#FA9223" stroke="#0B2130" stroke-width="3"/></svg>`,
  );

type ScrapbookRow = {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  cover_image_url: string | null;
  cover_url: string | null;
  location_name: string | null;
  city: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
  is_public: boolean;
  created_at: string;
  updated_at: string;
  scrapbook_members?: Array<{ count: number }>;
  scrapbook_assets?: Array<{ count: number }>;
  owner?: ProfileEmbed | null;
  members?: Array<{ user_id: string; profile: ProfileEmbed | null }>;
};

/** Perfil embebido (null si es privado y RLS no deja leerlo). */
type ProfileEmbed = { username: string | null; display_name: string | null; avatar_url: string | null };

const PROFILE_EMBED = "profile:profiles(username,display_name,avatar_url)";

const toMember = (profile: ProfileEmbed | null | undefined): ScrapbookMember => ({
  name: profile?.display_name?.trim() ?? "",
  username: profile?.username?.trim() || undefined,
  avatarUrl: profile?.avatar_url || undefined,
});

/** Propietario primero y luego los invitados (sin repetir al propietario si también figura como miembro). */
function rowMembers(row: ScrapbookRow): ScrapbookMember[] | undefined {
  if (!row.members) return undefined;
  const guests = row.members.filter((member) => member.user_id !== row.owner_id).map((member) => toMember(member.profile));
  return [toMember(row.owner), ...guests];
}

export type RepositoryDeps = {
  client: SupabaseClient;
  getAccessToken: () => Promise<string | null>;
  getUserId: () => string | null;
  /** Convierte una data URL en Blob (inyectable en tests). */
  toBlob?: (src: string) => Promise<Blob>;
};

const SCRAPBOOK_SELECT =
  "id,owner_id,title,description,cover_image_url,cover_url,location_name,city,country,latitude,longitude,is_public,created_at,updated_at,scrapbook_members(count),scrapbook_assets(count)," +
  `owner:profiles!owner_id(username,display_name,avatar_url),members:scrapbook_members(user_id,${PROFILE_EMBED})`;

export function rowToScrapbook(row: ScrapbookRow, index: number, cover: string): Scrapbook {
  const location = row.location_name || [row.city, row.country].filter(Boolean).join(", ") || "Sin ubicación";
  return {
    id: row.id,
    title: row.title,
    description: row.description ?? undefined,
    location,
    country: row.country ?? "",
    cover,
    photos: row.scrapbook_assets?.[0]?.count ?? 0,
    invited: row.scrapbook_members?.[0]?.count ?? 0,
    updated: "",
    palette: PALETTES[index % PALETTES.length],
    latitude: row.latitude ?? undefined,
    longitude: row.longitude ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    source: "cloud",
    ownerId: row.owner_id,
    isPublic: row.is_public,
    members: rowMembers(row),
  };
}

/** Storage responde 400 o 409 «Duplicate» si el archivo ya está: es la subida anterior, que sí llegó. */
const isAlreadyThere = (error: unknown) => error instanceof SupabaseError && (error.status === 409 || /duplicate|already exists/i.test(`${error.code} ${error.message}`));

const extensionFor = (mime: string) => (mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg");

export function createScrapbookRepository({ client, getAccessToken, getUserId, toBlob = async (src) => (await fetch(src)).blob() }: RepositoryDeps) {
  async function token() {
    const accessToken = await getAccessToken();
    if (!accessToken) throw new SupabaseError("Inicia sesión para sincronizar tus scrapbooks.", 401, "no_session");
    return accessToken;
  }

  async function signPaths(paths: string[]) {
    const unique = Array.from(new Set(paths));
    if (unique.length === 0) return new Map<string, string>();
    const result = await client.request<Array<{ path: string; signedURL: string | null; error: string | null }>>(`/storage/v1/object/sign/${SCRAPBOOK_MEDIA_BUCKET}`, {
      method: "POST",
      accessToken: await token(),
      body: { expiresIn: SIGNED_URL_TTL_SECONDS, paths: unique },
    });
    const map = new Map<string, string>();
    for (const item of result ?? []) {
      if (item.signedURL) map.set(item.path, `${client.config.url}/storage/v1${item.signedURL.startsWith("/") ? "" : "/"}${item.signedURL}`);
    }
    return map;
  }

  /** Sustituye las referencias storage:// por URLs firmadas para poder pintarlas. */
  async function resolveMedia(composition: ScrapbookComposition): Promise<ScrapbookComposition> {
    const pathOf = (element: CanvasElement) => (needsUpload(element) ? null : element.asset?.storagePath ?? storagePathFromRef(element.src));
    const paths = composition.elements.map(pathOf).filter((path): path is string => !!path);
    if (paths.length === 0) return composition;
    const signed = await signPaths(paths);
    return {
      ...composition,
      elements: composition.elements.map((element) => {
        const path = pathOf(element);
        if (!path) return element;
        return { ...element, src: signed.get(path) ?? element.src, asset: { ...element.asset, storagePath: path, inline: false } };
      }),
    };
  }

  /** Convierte filas en scrapbooks firmando sus portadas de Storage. */
  async function withCovers(rows: ScrapbookRow[]): Promise<Scrapbook[]> {
    const coverPaths = rows.map((row) => storagePathFromRef(row.cover_image_url ?? row.cover_url)).filter((path): path is string => !!path);
    const signed = await signPaths(coverPaths).catch(() => new Map<string, string>());
    return rows.map((row, index) => {
      const raw = row.cover_image_url ?? row.cover_url;
      const path = storagePathFromRef(raw);
      const cover = path ? signed.get(path) ?? EMPTY_COVER : raw || EMPTY_COVER;
      return rowToScrapbook(row, index, cover);
    });
  }

  /**
   * Scrapbooks de Home: los míos y aquellos en los que soy miembro.
   * RLS también deja leer los públicos de otros; esos van al mapa de Explorar, no a mi biblioteca.
   */
  async function listScrapbooks(): Promise<Scrapbook[]> {
    const accessToken = await token();
    const userId = getUserId();
    const [rows, memberships] = await Promise.all([
      client.request<ScrapbookRow[]>(`/rest/v1/scrapbooks?select=${SCRAPBOOK_SELECT}&order=updated_at.desc`, { accessToken }),
      userId
        ? client.request<Array<{ scrapbook_id: string }>>(`/rest/v1/scrapbook_members?select=scrapbook_id&user_id=eq.${encodeURIComponent(userId)}`, { accessToken }).catch(() => [])
        : Promise.resolve([]),
    ]);
    const memberOf = new Set((memberships ?? []).map((item) => item.scrapbook_id));
    return withCovers(rows.filter((row) => !userId || row.owner_id === userId || memberOf.has(row.id)));
  }

  /** Público ↔ privado. Solo el propietario puede cambiarlo (RLS). */
  async function setScrapbookVisibility(id: string, isPublic: boolean) {
    const rows = await client.request<Array<{ id: string; is_public: boolean }>>(`/rest/v1/scrapbooks?id=eq.${encodeURIComponent(id)}&select=id,is_public`, {
      method: "PATCH",
      accessToken: await token(),
      headers: { Prefer: "return=representation" },
      body: { is_public: isPublic },
    });
    // Si RLS lo bloquea (no eres el propietario), PostgREST no devuelve filas en lugar de dar error.
    if (!rows?.length) throw new SupabaseError("Solo el propietario puede cambiar la visibilidad.", 403, "not_owner");
    return rows[0].is_public;
  }

  async function createScrapbook(input: { title: string; description?: string; location?: string }): Promise<Scrapbook> {
    const userId = getUserId();
    if (!userId) throw new SupabaseError("Inicia sesión para crear scrapbooks.", 401, "no_session");
    const [row] = await client.request<ScrapbookRow[]>(`/rest/v1/scrapbooks?select=${SCRAPBOOK_SELECT}`, {
      method: "POST",
      accessToken: await token(),
      headers: { Prefer: "return=representation" },
      body: { owner_id: userId, title: input.title.trim(), description: input.description?.trim() || null, location_name: input.location?.trim() || null },
    });
    return rowToScrapbook(row, 0, EMPTY_COVER);
  }

  async function deleteScrapbook(id: string) {
    const rows = await client.request<Array<{ id: string }>>(`/rest/v1/scrapbooks?id=eq.${encodeURIComponent(id)}&select=id`, {
      method: "DELETE",
      accessToken: await token(),
      headers: { Prefer: "return=representation" },
    });
    // RLS no da error si no eres el propietario: sin filas no se ha borrado nada, y los borradores no se pueden tirar.
    if (!rows?.length) throw new SupabaseError("No se ha borrado: solo puede hacerlo el propietario.", 403, "not_owner");
  }

  /** Página y elementos tal como están en la nube, con las fotos como referencia de Storage. */
  async function fetchRemote(scrapbookId: string): Promise<ScrapbookComposition | null> {
    const accessToken = await token();
    const [page] = (await client.request<ScrapbookPageRow[]>(`/rest/v1/scrapbook_pages?scrapbook_id=eq.${encodeURIComponent(scrapbookId)}&order=sort_order.asc&limit=1`, { accessToken, timeoutMs: REQUEST_TIMEOUT_MS })) ?? [];
    if (!page) return null;
    const rows = await client.request<ScrapbookElementRow[]>(`/rest/v1/scrapbook_elements?page_id=eq.${encodeURIComponent(page.id)}&order=z_index.asc`, { accessToken, timeoutMs: REQUEST_TIMEOUT_MS });
    const composition = rowsToComposition(page, rows ?? []);
    return composition && { ...composition, pageId: page.id };
  }

  async function loadComposition(scrapbookId: string): Promise<ScrapbookComposition | null> {
    const remote = await fetchRemote(scrapbookId);
    return remote && resolveMedia(remote);
  }

  /**
   * Sube a Storage las fotos que siguen embebidas (data URL) y registra sus metadatos.
   * El archivo se llama como el `assetId` de la foto: repetir la subida escribe en el mismo sitio
   * (la política de Storage deja a quien la subió reemplazarla) y no crea copias.
   */
  async function uploadInlineMedia(scrapbookId: string, composition: ScrapbookComposition) {
    const userId = getUserId();
    if (!userId) throw new SupabaseError("Inicia sesión para subir fotos.", 401, "no_session");
    const pending = new Map(composition.elements.filter(needsUpload).map((element) => [element.asset!.assetId!, element]));
    if (pending.size === 0) return { composition, uploaded: false };

    // La fila se escribe después del archivo: si ya existe, la foto está subida y no se gastan datos otra vez.
    const registered = await client.request<Array<{ id: string; storage_path: string; mime_type: string }>>(`/rest/v1/scrapbook_assets?select=id,storage_path,mime_type&id=in.(${Array.from(pending.keys()).join(",")})`, {
      accessToken: await token(),
      timeoutMs: REQUEST_TIMEOUT_MS,
    });
    const done = new Map((registered ?? []).map((row) => [row.id, { storagePath: row.storage_path, mimeType: row.mime_type }]));

    for (const [assetId, element] of Array.from(pending)) {
      if (done.has(assetId)) continue;
      const blob = await toBlob(element.src!);
      const mimeType = blob.type || element.asset?.mimeType || "image/jpeg";
      const path = buildAssetStoragePath(scrapbookId, userId, assetId, `image/${extensionFor(mimeType)}`);
      const accessToken = await token();
      await client
        .request(`/storage/v1/object/${SCRAPBOOK_MEDIA_BUCKET}/${path}`, {
          method: "POST",
          accessToken,
          rawBody: blob,
          headers: { "Content-Type": mimeType, "x-upsert": "true", "cache-control": "31536000" },
          timeoutMs: UPLOAD_TIMEOUT_MS,
        })
        .catch((error) => {
          if (!isAlreadyThere(error)) throw error;
        });
      // Sin política de UPDATE en scrapbook_assets: si la fila ya existe se deja como está.
      await client.request("/rest/v1/scrapbook_assets?on_conflict=id", {
        method: "POST",
        accessToken,
        headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: {
          id: assetId,
          scrapbook_id: scrapbookId,
          uploaded_by: userId,
          storage_path: path,
          mime_type: mimeType,
          width: element.asset?.width ?? null,
          height: element.asset?.height ?? null,
        },
        timeoutMs: REQUEST_TIMEOUT_MS,
      });
      done.set(assetId, { storagePath: path, mimeType });
    }
    const elements = composition.elements.map((element) => {
      const file = needsUpload(element) ? done.get(element.asset!.assetId!) : undefined;
      return file ? { ...element, asset: { ...element.asset, ...file, inline: false } } : element;
    });
    return { composition: { ...composition, elements }, uploaded: true };
  }

  /**
   * Comprueba que la nube sigue donde la dejamos. Devuelve lo que hay ahora y si ya es
   * exactamente lo que queremos guardar; si es de otro dispositivo, lanza ConflictError.
   */
  async function checkRemote(scrapbookId: string, composition: ScrapbookComposition, { base, attempts = [] }: SaveOptions) {
    const remote = await fetchRemote(scrapbookId);
    if (!remote) return { remote, same: false };
    const print = compositionFingerprint(remote);
    const unfinished = Date.parse(remote.updatedAt) === UNFINISHED_VERSION_MS;
    // Con la versión de partida no basta con que coincida: pudo cortarse justo antes de marcar la página.
    if (!unfinished && remote.updatedAt !== base && print === compositionFingerprint(composition)) return { remote, same: true };
    const ours = base === undefined || unfinished || remote.updatedAt === base || attempts.includes(print);
    if (!ours) throw new ConflictError(await resolveMedia(remote).catch(() => remote));
    return { remote, same: false };
  }

  /**
   * Guarda la composición. El orden importa: fotos → elementos → página. La página lleva la
   * versión y se escribe la última y solo si nadie la ha tocado, así un corte a medias deja la
   * versión anterior y nunca parece un cambio hecho en otro dispositivo.
   * `updatedAt` del resultado es la versión de la nube.
   */
  async function saveComposition(scrapbookId: string, composition: ScrapbookComposition, options: SaveOptions = {}): Promise<ScrapbookComposition> {
    const userId = getUserId();
    if (!userId) throw new SupabaseError("Inicia sesión para guardar en la nube.", 401, "no_session");
    const prepared = ensureAssetIds(ensureUuidIds(composition));
    let { remote, same } = await checkRemote(scrapbookId, prepared, options);
    const { composition: ready, uploaded } = await uploadInlineMedia(scrapbookId, prepared);
    // Subir fotos puede tardar minutos: antes de escribir volvemos a mirar.
    if (uploaded && !same) ({ remote, same } = await checkRemote(scrapbookId, prepared, options));

    // En la base de datos las fotos subidas se guardan como referencia de Storage, nunca como bytes.
    const forDatabase: ScrapbookComposition = {
      ...ready,
      elements: ready.elements.map((element) => (element.asset?.storagePath ? { ...element, src: toStorageRef(element.asset.storagePath) } : element)),
    };
    const pageId = remote?.pageId ?? createElementId();
    let version = remote?.updatedAt ?? "";
    if (!same) version = await writeRows(scrapbookId, pageId, userId, forDatabase, remote);

    // Portada = primera foto de la composición. Solo el propietario puede cambiarla (RLS): si no lo es, se ignora.
    const coverPhoto = sortByZ(forDatabase.elements).find((element) => element.type === "photo" && storagePathFromRef(element.src));
    await client
      .request(`/rest/v1/scrapbooks?id=eq.${encodeURIComponent(scrapbookId)}`, {
        method: "PATCH",
        accessToken: await token(),
        headers: { Prefer: "return=minimal" },
        body: { updated_at: version, ...(coverPhoto ? { cover_image_url: coverPhoto.src } : {}) },
        timeoutMs: REQUEST_TIMEOUT_MS,
      })
      .catch(() => undefined);

    // Ya está guardado: que falle la firma de las fotos no lo convierte en un error.
    const stored = { ...ready, pageId, updatedAt: version };
    return resolveMedia(stored).catch(() => stored);
  }

  async function writeRows(scrapbookId: string, pageId: string, userId: string, composition: ScrapbookComposition, remote: ScrapbookComposition | null) {
    const accessToken = await token();
    const { page, elements } = compositionToRows(composition, { scrapbookId, pageId, createdBy: userId });
    let base = remote?.updatedAt;
    if (!base) {
      // Los elementos necesitan que exista su página: se crea marcada como «sin terminar».
      const [created] =
        (await client.request<ScrapbookPageRow[]>("/rest/v1/scrapbook_pages", {
          method: "POST",
          accessToken,
          headers: { Prefer: "return=representation" },
          body: { ...page, updated_at: new Date(UNFINISHED_VERSION_MS).toISOString() },
          timeoutMs: REQUEST_TIMEOUT_MS,
        })) ?? [];
      base = created.updated_at;
    }
    if (elements.length > 0) {
      await client.request("/rest/v1/scrapbook_elements?on_conflict=id", {
        method: "POST",
        accessToken,
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: elements,
        timeoutMs: REQUEST_TIMEOUT_MS,
      });
    }
    // Se borra solo lo que hemos visto y ya no está: nunca algo que otra persona acabe de añadir.
    const keep = new Set(elements.map((row) => row.id));
    const stale = (remote?.elements ?? []).map((element) => element.id).filter((id) => !keep.has(id));
    for (let index = 0; index < stale.length; index += 100) {
      await client.request(`/rest/v1/scrapbook_elements?page_id=eq.${pageId}&id=in.(${stale.slice(index, index + 100).join(",")})`, { method: "DELETE", accessToken, timeoutMs: REQUEST_TIMEOUT_MS });
    }
    const { width, height, background, background_json } = page;
    const [marked] =
      (await client.request<Array<{ updated_at: string }>>(`/rest/v1/scrapbook_pages?id=eq.${pageId}&updated_at=eq.${encodeURIComponent(base)}&select=updated_at`, {
        method: "PATCH",
        accessToken,
        headers: { Prefer: "return=representation" },
        body: { width, height, background, background_json },
        timeoutMs: REQUEST_TIMEOUT_MS,
      })) ?? [];
    if (marked) return marked.updated_at;
    // Nadie ha actualizado la fila: o alguien se adelantó o ya no podemos editar este álbum.
    const now = await fetchRemote(scrapbookId);
    if (now && now.updatedAt !== base) throw new ConflictError(await resolveMedia(now).catch(() => now));
    throw new SupabaseError("Ya no tienes permiso para editar este álbum.", 403, "not_editor");
  }

  return { listScrapbooks, setScrapbookVisibility, createScrapbook, deleteScrapbook, loadComposition, saveComposition, resolveMedia, signPaths };
}

export type ScrapbookRepository = ReturnType<typeof createScrapbookRepository>;
