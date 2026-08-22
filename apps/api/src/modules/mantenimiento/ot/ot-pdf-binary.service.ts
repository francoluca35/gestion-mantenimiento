import { existsSync } from 'fs';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

const CHROMIUM_CANDIDATES = [
	process.env.PUPPETEER_EXECUTABLE_PATH,
	'/usr/bin/chromium',
	'/usr/bin/chromium-browser',
	'/usr/bin/google-chrome',
	'/usr/bin/google-chrome-stable',
	'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
	'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
].filter((p): p is string => !!p?.trim());

function resolveChromiumExecutable(): string | undefined {
	for (const candidate of CHROMIUM_CANDIDATES) {
		if (existsSync(candidate)) return candidate;
	}
	return undefined;
}

@Injectable()
export class OtPdfBinaryService {
	private readonly logger = new Logger(OtPdfBinaryService.name);

	async htmlToPdf(html: string): Promise<Buffer> {
		let browser: { close: () => Promise<void> } | null = null;
		try {
			const puppeteer = await import('puppeteer');
			const executablePath = resolveChromiumExecutable();
			browser = await puppeteer.default.launch({
				headless: true,
				...(executablePath ? { executablePath } : {}),
				args: [
					'--no-sandbox',
					'--disable-setuid-sandbox',
					'--disable-dev-shm-usage',
					'--disable-gpu',
					'--font-render-hinting=none',
				],
			});
			const page = await (browser as any).newPage();
			await page.setContent(html, { waitUntil: 'domcontentloaded' });
			const pdf = await page.pdf({
				format: 'A4',
				printBackground: true,
				margin: { top: '12mm', right: '10mm', bottom: '12mm', left: '10mm' },
			});
			return Buffer.from(pdf);
		} catch (error) {
			this.logger.error('No se pudo generar PDF binario', error);
			throw new ServiceUnavailableException(
				'Generación de PDF no disponible en este entorno. Usá la vista HTML / imprimir.',
			);
		} finally {
			if (browser) {
				await browser.close().catch(() => undefined);
			}
		}
	}
}
