import QRCode from 'qrcode';
import { env } from '../config/env';

export function buildTableQrUrl(qrToken: string, baseOrigin?: string): string {
  const origin = (baseOrigin || env.clientOrigin).replace(/\/+$/, '');
  return `${origin}/t/${qrToken}`;
}

export async function generateQrCodeDataUrl(content: string): Promise<string> {
  return QRCode.toDataURL(content, {
    width: 360,
    margin: 2,
    color: {
      dark: '#14201c',
      light: '#fffdf9',
    },
  });
}

export async function generateQrCodeSvg(content: string): Promise<string> {
  return QRCode.toString(content, {
    type: 'svg',
    margin: 2,
    color: {
      dark: '#14201c',
      light: '#fffdf9',
    },
  });
}
