import { profile } from './content/profile';
import { contact } from './content/contact';

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const area = document.createElement('textarea'); area.value = text; area.style.position = 'fixed'; area.style.opacity = '0';
    document.body.append(area); area.select();
    let success = false; try { success = document.execCommand('copy'); } catch { /* Display selectable text when copying is denied. */ }
    area.remove(); return success;
  }
}
export function downloadCv(): void {
  if (profile.cvUrl) { const a = document.createElement('a'); a.href = profile.cvUrl; a.download = 'CV.pdf'; a.click(); return; }
  // A valid small PDF keeps the default download functional without a binary asset.
  const lines = [profile.name.en, profile.role.en, profile.affiliation.en, '', 'EXAMPLE CV - REPLACE BEFORE SHARING', '', 'Research interests:', ...profile.interests, '', 'Contact: ' + contact.email];
  const escaped = (text: string) => text.replace(/[^\x20-\x7E]/g, '-').replace(/[\\()]/g, '\\$&');
  const stream = `BT /F1 14 Tf 48 780 Td 22 TL ${lines.map((line, i) => `${i ? 'T* ' : ''}(${escaped(line)}) Tj`).join('\n')} ET`;
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
  let pdf = '%PDF-1.4\n'; const offsets = [0];
  objects.forEach((object, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${object}\nendobj\n`; });
  const xref = pdf.length; pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
  const a = document.createElement('a'); a.href = url; a.download = 'CV-example.pdf'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
