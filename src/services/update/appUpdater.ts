import { APK_ASSET_NAME, APP_VERSION, GITHUB_REPO } from '../../version';

export interface AppUpdateInfo {
  currentVersion: string;
  latestName: string;
  publishedAt: string;
  apkUrl: string;
  sizeMb: string;
  updateAvailable: boolean;
}

const RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/tags/latest-apk`;
const FALLBACK_APK_URL = `https://github.com/${GITHUB_REPO}/releases/download/latest-apk/${APK_ASSET_NAME}`;

export async function checkForAppUpdate(): Promise<AppUpdateInfo> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(RELEASE_API, {
      signal: controller.signal,
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) {
      throw new Error(`GitHub API returned ${res.status}`);
    }
    const data = (await res.json()) as {
      name?: string;
      published_at?: string;
      assets?: Array<{ name?: string; browser_download_url?: string; size?: number }>;
    };

    const asset = data.assets?.find((a) => a.name === APK_ASSET_NAME) ?? data.assets?.[0];
    const publishedAt = data.published_at ?? '';
    const lastSeen = localStorage.getItem('aero_obd_known_release_at');

    // Also check if release name contains a newer version or a newer build timestamp
    const updateAvailable = Boolean(
      publishedAt && (!lastSeen || new Date(publishedAt).getTime() > new Date(lastSeen).getTime())
    );

    return {
      currentVersion: APP_VERSION,
      latestName: data.name ?? 'AeroOBD Cockpit APK',
      publishedAt,
      apkUrl: asset?.browser_download_url ?? FALLBACK_APK_URL,
      sizeMb: asset?.size ? `${(asset.size / (1024 * 1024)).toFixed(1)} MB` : '—',
      updateAvailable,
    };
  } finally {
    window.clearTimeout(timeout);
  }
}

export function markUpdateDownloaded(publishedAt: string): void {
  if (publishedAt) {
    localStorage.setItem('aero_obd_known_release_at', publishedAt);
  }
}
