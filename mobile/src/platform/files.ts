import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import type { Session } from './session';

const safe = (n: string) => n.replace(/[^\p{L}\p{N} ._-]/gu, '_');

/** Save text (CSV, ICS, JSON) to the app cache and open the system share sheet. */
export async function shareText(name: string, text: string, mime = 'text/plain') {
  const f = new File(Paths.cache, safe(name)); if (f.exists) f.delete(); f.create(); f.write(text);
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(f.uri, { mimeType: mime, dialogTitle: name });
}
/** Download a server file (documents are decrypted by the server) and open the share sheet. */
export async function shareServerFile(session: Session, path: string, name: string) {
  const f = new File(Paths.cache, safe(name)); if (f.exists) f.delete();
  const out = await File.downloadFileAsync(session.fileUrl(path), f, { headers: session.authHeader() });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(out.uri, { dialogTitle: name });
}
/** Let the user pick a file; returns uri/name/mime/size or null. */
export async function pickFile(types: string[] = ['*/*']) {
  const r = await DocumentPicker.getDocumentAsync({ type: types, copyToCacheDirectory: true }); if (r.canceled) return null; const a = r.assets[0];
  return { uri: a.uri, name: a.name, mime: a.mimeType ?? 'application/octet-stream', size: a.size ?? 0 };
}
/** Pick a text file and return its contents (CSV/ICS/JSON import). */
export async function pickText(types: string[] = ['*/*']) { const p = await pickFile(types); if (!p) return null; return { name: p.name, text: await new File(p.uri).text() }; }
