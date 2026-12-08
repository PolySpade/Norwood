/**
 * Expo SDK 58 PDF generation and native sharing wrapper for doctor exports.
 */
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export type ShareDoctorExportPdfResult =
  | { ok: true; uri: string }
  | { ok: false; reason: 'unavailable' | 'error'; uri?: string };

export async function shareDoctorExportPdf(
  html: string,
  dialogTitle: string
): Promise<ShareDoctorExportPdfResult> {
  let uri: string | undefined;
  try {
    const printed = await Print.printToFileAsync({ html });
    uri = printed.uri;
    if (!uri) {
      return { ok: false, reason: 'error' };
    }
    const available = await Sharing.isAvailableAsync();
    if (!available) {
      return { ok: false, reason: 'unavailable', uri };
    }
    await Sharing.shareAsync(uri, {
      UTI: '.pdf',
      mimeType: 'application/pdf',
      dialogTitle,
    });
    return { ok: true, uri };
  } catch {
    return uri ? { ok: false, reason: 'error', uri } : { ok: false, reason: 'error' };
  }
}
