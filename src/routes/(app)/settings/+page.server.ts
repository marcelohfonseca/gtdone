import { fail, redirect } from '@sveltejs/kit';
import { GtdError } from '#lib/gtd/core.ts';
import {
	digestStatus,
	generateInboundToken,
	getAllowedSenders,
	hasInboundToken,
	loadDigestConfig,
	revokeInboundToken,
	saveDigestConfig,
	sendDigestNow,
	setAllowedSenders
} from '#lib/gtd/integrations.ts';
import { getSetting, setSetting } from '#lib/gtd/organize.ts';
import { tx } from '#lib/gtd/items.ts';
import { clearData, importData, parseExport } from '#lib/gtd/portability.ts';
import { canSeedSampleData, markOnboardingPending, seedSampleData } from '#lib/gtd/sample-data.ts';
import { savePreferences } from '#lib/gtd/preferences.ts';
import { backupDatabase } from '#lib/db/backup.ts';
import { getBackupDir } from '#lib/server/backup-scheduler.ts';
import { getDb } from '#lib/server/db.ts';
import { mailerConfigured, sendMail } from '#lib/server/mailer.ts';
import type { Actions, PageServerLoad, RequestEvent } from './$types';

const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

export const load: PageServerLoad = () => {
	const db = getDb();
	return {
		retentionDays: Number(getSetting(db, 'logbook.retentionDays') ?? 0),
		trashRetentionDays: Number(getSetting(db, 'trash.retentionDays') ?? 30),
		canSeed: canSeedSampleData(db),
		inbound: { hasToken: hasInboundToken(db), senders: getAllowedSenders(db) },
		digest: { config: loadDigestConfig(db), status: digestStatus(db), smtp: mailerConfigured() }
	};
};

type Extra = { message?: string; token?: string };

async function guarded(ev: RequestEvent, section: string, fn: (fd: FormData) => Promise<Extra | void> | Extra | void) {
	try {
		const extra = (await fn(await ev.request.formData())) ?? {};
		return { ok: true as const, section, message: extra.message ?? '', token: extra.token ?? '', error: '' };
	} catch (e) {
		if (e instanceof GtdError) {
			return fail(e.status, { ok: false as const, section, message: '', token: '', error: e.message });
		}
		throw e;
	}
}

async function readImport(fd: FormData): Promise<unknown> {
	const file = fd.get('file');
	if (!(file instanceof File) || file.size === 0) throw new GtdError('escolha um arquivo de exportação');
	if (file.size > MAX_IMPORT_BYTES) throw new GtdError('arquivo grande demais');
	return parseExport(await file.text());
}

export const actions: Actions = {
	save: (ev) =>
		guarded(ev, 'prefs', (fd) => {
			const values: Record<string, unknown> = {};
			fd.forEach((v, k) => {
				if (k !== 'retentionDays' && k !== 'trashRetentionDays') values[k] = v;
			});
			const db = getDb();
			// Valida tudo antes de gravar qualquer coisa: falha numa preferência
			// não deixa retenção aplicada pela metade (tudo-ou-nada, como savePreferences).
			const readDays = (key: string) => {
				const days = Number(fd.get(key));
				if (!Number.isInteger(days) || days < 0 || days > 3650) {
					throw new GtdError('informe um número de dias entre 0 e 3650');
				}
				return days;
			};
			const logbookDays = fd.has('retentionDays') ? readDays('retentionDays') : null;
			const trashDays = fd.has('trashRetentionDays') ? readDays('trashRetentionDays') : null;
			tx(db, () => {
				if (logbookDays != null) setSetting(db, 'logbook.retentionDays', String(logbookDays));
				if (trashDays != null) setSetting(db, 'trash.retentionDays', String(trashDays));
				savePreferences(db, values);
			});
		}),
	validateImport: (ev) =>
		guarded(ev, 'import', async (fd) => {
			const summary = importData(getDb(), await readImport(fd), { dryRun: true });
			return { message: `Arquivo válido: ${Object.entries(summary).map(([t, n]) => `${t} ${n}`).join(', ')}.` };
		}),
	importData: (ev) =>
		guarded(ev, 'import', async (fd) => {
			if (fd.get('confirm') !== 'yes') throw new GtdError('confirme a substituição dos dados atuais');
			const payload = await readImport(fd);
			const db = getDb();
			importData(db, payload, { dryRun: true });
			backupDatabase(db, { backupDir: getBackupDir() });
			importData(db, payload);
			return { message: 'Dados importados. Um backup do estado anterior foi criado.' };
		}),
	// Apagar todos os dados: backup de segurança primeiro (nada é apagado se ele
	// falhar), banco volta ao estado default e a oferta de itens de exemplo
	// reaparece — o mesmo ponto de partida de uma conta nova.
	resetData: (ev) =>
		guarded(ev, 'reset', (fd) => {
			if (fd.get('confirm') !== 'yes') throw new GtdError('confirme a exclusão de todos os dados');
			const db = getDb();
			try {
				backupDatabase(db, { backupDir: getBackupDir() });
			} catch (e) {
				throw new GtdError(`falha ao criar o backup de segurança; nada foi apagado: ${e instanceof Error ? e.message : 'erro'}`, 500);
			}
			clearData(db);
			markOnboardingPending(db);
			throw redirect(303, '/welcome');
		}),
	genToken: (ev) => guarded(ev, 'email', () => ({ token: generateInboundToken(getDb()) })),
	// Gerar dados de exemplo a pedido (Preferências › Dados): a mesma semente do
	// primeiro acesso. O botão só habilita com dados vazios, e a defesa de "banco
	// vazio" no domínio continua valendo.
	seedSample: (ev) =>
		guarded(ev, 'seed', () => {
			seedSampleData(getDb());
			return { message: 'Itens de exemplo criados.' };
		}),
	revokeToken: (ev) => guarded(ev, 'email', () => revokeInboundToken(getDb())),
	saveSenders: (ev) =>
		guarded(ev, 'email', (fd) => {
			setAllowedSenders(getDb(), fd.get('senders'));
		}),
	saveDigest: (ev) =>
		guarded(ev, 'digest', (fd) => {
			saveDigestConfig(getDb(), {
				enabled: fd.get('enabled') === 'on',
				days: fd.getAll('days'),
				time: fd.get('time'),
				to: fd.get('to')
			});
		}),
	sendDigest: (ev) =>
		guarded(ev, 'digest', async () => {
			try {
				await sendDigestNow(getDb(), sendMail);
			} catch (e) {
				if (e instanceof GtdError) throw e;
				throw new GtdError(`falha ao enviar: ${e instanceof Error ? e.message : 'erro'}`, 502);
			}
			return { message: 'Email de teste enviado.' };
		})
};
