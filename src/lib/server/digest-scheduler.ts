import type { Database } from '#lib/db/client.ts';
import { runDigestTick } from '#lib/gtd/integrations.ts';
import { log } from './log.ts';
import { mailerConfigured, sendMail } from './mailer.ts';

export function ensureDigestScheduler(db: Database): void {
	const runtime = globalThis as typeof globalThis & { __gtdoneDigestTimer?: NodeJS.Timeout };
	if (runtime.__gtdoneDigestTimer) return;
	let running = false;
	runtime.__gtdoneDigestTimer = setInterval(async () => {
		if (running || !mailerConfigured()) return;
		running = true;
		try {
			const r = await runDigestTick(db, new Date(), sendMail);
			if (r === 'failed') log('error', 'digest.failed', { message: 'falha ao enviar o email do Foco' });
		} catch (e) {
			log('error', 'digest.failed', {
				message: e instanceof Error ? e.message : 'erro desconhecido'
			});
		} finally {
			running = false;
		}
	}, 60_000);
	runtime.__gtdoneDigestTimer.unref();
}
