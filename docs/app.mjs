import { CLIENT_ID } from "./config.mjs";
import { SCOPE, DriveError, listSaves, downloadSave } from "./drive.mjs";

const signIn = document.querySelector("#sign-in");
const status = document.querySelector("#status");
const results = document.querySelector("#results");
const filesList = document.querySelector("#files");
const downloadAll = document.querySelector("#download-all");
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
let session = null;
let files = [];
let auth;

function message(text, isError = false) {
  status.textContent = text;
  status.toggleAttribute("data-error", isError);
}

function setBusy(busy) {
  signIn.disabled = busy;
  for (const button of results.querySelectorAll("button")) button.disabled = busy;
}

function clearFiles() {
  session = null;
  files = [];
  filesList.replaceChildren();
  results.hidden = true;
}

function showFailure(error) {
  if (error instanceof DriveError && error.status === 401) {
    clearFiles();
    signIn.textContent = "Continue with Google";
    message("Your Google session expired. Continue with Google to reconnect.", true);
  } else if (error instanceof DriveError && error.status === 403) {
    message("Google Drive denied access. Check that you approved the Equip Next permission, then try again.", true);
  } else if (error instanceof SyntaxError) {
    message("A save is no longer valid JSON. You can still try downloading the other files individually.", true);
  } else {
    message("The request couldn’t finish. Try again in a moment.", true);
  }
}

function renderFiles() {
  filesList.replaceChildren(...files.map((file) => {
    const li = document.createElement("li");
    const details = document.createElement("div");
    const title = document.createElement("p");
    title.className = "file-title";
    title.textContent = `${file.label} · ${file.region}`;
    const meta = document.createElement("p");
    meta.className = "meta";
    const modified = new Date(file.modifiedTime);
    meta.textContent = Number.isNaN(modified.valueOf())
      ? file.downloadName : `${file.downloadName} · ${dateFormat.format(modified)}`;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Download";
    button.setAttribute("aria-label", `Download ${file.downloadName}`);
    button.addEventListener("click", () => save([file]));
    details.append(title, meta);
    li.append(details, button);
    return li;
  }));
  results.hidden = files.length === 0;
}

function saveBlob(name, bytes, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

async function save(requested, asZip = false) {
  if (!session || Date.now() >= session.expiresAt) {
    showFailure(new DriveError(401));
    return;
  }
  setBusy(true);
  message(asZip ? "Preparing your ZIP…" : "Reading your save from Google Drive…");
  try {
    if (asZip) {
      const { zipSync } = await import("./vendor/esm/browser.mjs");
      const content = {};
      for (const file of requested) content[file.downloadName] = await downloadSave(file, session.token);
      saveBlob("ffbe-equip-next-saves.zip", zipSync(content, { level: 0 }), "application/zip");
    } else {
      const [file] = requested;
      saveBlob(file.downloadName, await downloadSave(file, session.token), "application/json");
    }
    message("Your download is ready.");
  } catch (error) {
    showFailure(error);
  } finally {
    setBusy(false);
  }
}

async function afterSignIn(response) {
  if (response.error || !response.access_token || !auth.hasGrantedAllScopes(response, SCOPE)) {
    message("Google did not grant access to the Equip Next app folder. You can try again.", true);
    setBusy(false);
    return;
  }
  session = { token: response.access_token, expiresAt: Date.now() + Number(response.expires_in || 3600) * 1000 };
  signIn.textContent = "Use another Google account";
  message("Looking for your old saves…");
  try {
    files = await listSaves(session.token);
    renderFiles();
    message(files.length ? `${files.length} save ${files.length === 1 ? "file" : "files"} found.`
      : "No FFBE Equip Next saves were found in this account. Try the Google account you used with Equip Next.");
  } catch (error) {
    showFailure(error);
  } finally {
    setBusy(false);
  }
}

function initialize() {
  const google = globalThis.google?.accounts?.oauth2;
  if (!google) {
    message("Google sign-in didn’t load. Refresh the page or check your browser’s content settings.", true);
    return;
  }
  auth = google;
  const tokenClient = auth.initTokenClient({
    client_id: CLIENT_ID,
    scope: SCOPE,
    include_granted_scopes: false,
    callback: afterSignIn,
    error_callback: ({ type }) => {
      message(type === "popup_closed" ? "Google sign-in was closed. You can try again."
        : "Google sign-in didn’t open. Allow pop-ups for this page and try again.", true);
      setBusy(false);
    },
  });
  signIn.addEventListener("click", () => {
    clearFiles();
    signIn.textContent = "Continue with Google";
    setBusy(true);
    message("Waiting for Google sign-in…");
    try {
      tokenClient.requestAccessToken({ prompt: "select_account" });
    } catch {
      message("Google sign-in couldn’t start. Refresh the page and try again.", true);
      setBusy(false);
    }
  });
  downloadAll.addEventListener("click", () => save(files, true));
  message("");
  setBusy(false);
}

if (!CLIENT_ID) {
  message("Google sign-in is being configured. Check back later.");
} else if (document.readyState === "complete" || globalThis.google?.accounts?.oauth2) {
  initialize();
} else {
  window.addEventListener("load", initialize, { once: true });
}
