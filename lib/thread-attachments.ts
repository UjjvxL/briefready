import type { SupabaseClient } from "@supabase/supabase-js";

export const maxAttachments = 5;
export const maxAttachmentBytes = 6 * 1024 * 1024;
const bucket = "thread-attachments";

const mimeByExtension: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  gif: "image/gif", heic: "image/heic", heif: "image/heif",
  pdf: "application/pdf",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt: "text/plain", csv: "text/csv", zip: "application/zip", mp4: "video/mp4",
};

export const attachmentAccept = Object.keys(mimeByExtension).map((ext) => "." + ext).join(",");
export type LinkMaterial = { kind: "link"; url: string };
export type PendingMaterial = LinkMaterial | { kind: "file"; file: File; mime: string };
export type PostedMaterial = LinkMaterial | { kind: "file"; path: string; name: string; bytes?: number; mime?: string };

export function fileMaterial(file: File): PendingMaterial {
  const extension = file.name.split(".").pop()?.toLowerCase();
  const mime = extension && Object.hasOwn(mimeByExtension, extension) ? mimeByExtension[extension] : "";
  if (!mime) throw new Error(file.name + " has an unsupported file type.");
  if (!file.size || file.size > maxAttachmentBytes) throw new Error(file.name + " must be between 1 byte and 6 MB.");
  if ([...file.name].length > 180 || /[\u0000-\u001f\u007f/\\]/.test(file.name))
    throw new Error("Use a filename up to 180 characters without slashes or control characters.");
  return { kind: "file", file, mime };
}

export function webLink(value: string) {
  try {
    const parsed = new URL(value.trim());
    if (!["https:", "http:"].includes(parsed.protocol) || parsed.username || parsed.password || parsed.href.length > 2048)
      return null;
    return parsed;
  } catch {
    return null;
  }
}

export function formatFileSize(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

/**
 * Upload pending files into the topic's private folder, then run the database call that references them.
 * If anything fails, the uploads are removed so nothing is left orphaned.
 */
export async function withUploads(db: SupabaseClient, topic: string, actor: string, pending: PendingMaterial[],
  send: (materials: PostedMaterial[]) => PromiseLike<{ error: { message: string } | null }>) {
  const storage = db.storage.from(bucket);
  const uploads: string[] = [];
  const materials: PostedMaterial[] = [];
  try {
    for (const material of pending) {
      if (material.kind === "link") {
        materials.push(material);
        continue;
      }
      const path = [topic, actor, crypto.randomUUID()].join("/");
      uploads.push(path);
      const { error } = await storage.upload(path, material.file, { contentType: material.mime, upsert: false });
      if (error) throw new Error("Couldn’t upload " + material.file.name + ". " + error.message);
      materials.push({ kind: "file", path, name: material.file.name });
    }
    const { error } = await send(materials);
    if (error) throw new Error(error.message);
  } catch (error) {
    if (uploads.length) await storage.remove(uploads).catch(() => {});
    throw error;
  }
}

export function postMaterials(db: SupabaseClient, topic: string, actor: string, action: string, message: string,
  pending: PendingMaterial[], asRole: string | null = null) {
  return withUploads(db, topic, actor, pending, (materials) =>
    db.rpc("post_topic_attachments", { topic, action, message, materials, as_role: asRole }));
}

export async function downloadMaterial(db: SupabaseClient, material: Extract<PostedMaterial, { kind: "file" }>) {
  const { data, error } = await db.storage.from(bucket).download(material.path);
  if (error || !data) throw new Error("Couldn’t download " + material.name + ". Try again.");
  const href = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = href;
  link.download = material.name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
