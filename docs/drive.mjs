export const SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const FILES_URL = "https://www.googleapis.com/drive/v3/files";
const SAVE_NAMES = /^(units|itemInventory|espers|settings|savedTeams)_(GL|JP)\.json$/;
const LABELS = { units: "Units", itemInventory: "Item inventory", espers: "Espers", settings: "Settings", savedTeams: "Saved teams" };

export class DriveError extends Error {
  constructor(status) {
    super(`Drive request failed (${status}).`);
    this.status = status;
  }
}

async function request(url, accessToken, requestFetch) {
  const response = await requestFetch(url, {
    method: "GET",
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
  });
  if (!response.ok) throw new DriveError(response.status);
  return response;
}

export async function listSaves(accessToken, requestFetch = fetch) {
  const params = new URLSearchParams({
    spaces: "appDataFolder",
    fields: "nextPageToken,files(id,name,size,modifiedTime)",
    pageSize: "100",
  });
  const files = [];
  const seenIds = new Set();
  do {
    const result = await request(`${FILES_URL}?${params}`, accessToken, requestFetch);
    const page = await result.json();
    for (const entry of page.files ?? []) {
      const match = SAVE_NAMES.exec(entry.name);
      if (!match || !entry.id || seenIds.has(entry.id)) continue;
      seenIds.add(entry.id);
      const [, type, region] = match;
      files.push({ ...entry, label: LABELS[type], region: region === "GL" ? "Global" : "Japan" });
    }
    if (!page.nextPageToken) break;
    params.set("pageToken", page.nextPageToken);
  } while (true);

  const copies = new Map();
  files.sort((a, b) => a.region.localeCompare(b.region) || a.label.localeCompare(b.label)
    || (b.modifiedTime ?? "").localeCompare(a.modifiedTime ?? "") || a.id.localeCompare(b.id));
  return files.map((entry) => {
    const copy = (copies.get(entry.name) ?? 0) + 1;
    copies.set(entry.name, copy);
    const downloadName = copy === 1 ? entry.name : `${entry.name.slice(0, -5)}-${copy}.json`;
    return { ...entry, downloadName };
  });
}

export async function downloadSave(file, accessToken, requestFetch = fetch) {
  const response = await request(`${FILES_URL}/${encodeURIComponent(file.id)}?alt=media`, accessToken, requestFetch);
  const bytes = new Uint8Array(await response.arrayBuffer());
  JSON.parse(new TextDecoder().decode(bytes));
  return bytes;
}
