import { profile } from './content/profile';

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    let success = false;
    try {
      success = document.execCommand('copy');
    } catch {
      /* Display selectable text when copying is denied. */
    }
    area.remove();
    return success;
  }
}

export function downloadCv(): void {
  if (!profile.cvUrl) return;
  const a = document.createElement('a');
  a.href = profile.cvUrl;
  a.download = 'CV.pdf';
  a.click();
}
