import type { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { hashPassword } from './password.ts';

// Token de uso único enviado por email; o banco guarda só o sha256 (nunca o token em claro).
export const DEFAULT_RESET_TTL_MS = 60 * 60 * 1000; // 1 hora

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

export type CreateResetResult =
	| { ok: true; token: string; email: string }
	| { ok: false; reason: string };

export function createPasswordReset(
	db: DatabaseSync,
	email: string,
	ttlMs: number = DEFAULT_RESET_TTL_MS
): CreateResetResult {
	if (typeof email !== 'string' || email.trim().length === 0 || !email.includes('@')) {
		return { ok: false, reason: 'email inválido' };
	}
	const row = db
		.prepare('SELECT id, email FROM users WHERE email = ?')
		.get(email.toLowerCase().trim()) as { id: number; email: string } | undefined;
	if (!row) {
		return { ok: false, reason: 'email não encontrado' };
	}
	const token = randomBytes(32).toString('base64url');
	const now = Date.now();
	db.exec('BEGIN;');
	try {
		// Um único token ativo por usuário: pedir de novo invalida o anterior.
		db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(Number(row.id));
		db.prepare(
			'INSERT INTO password_resets (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)'
		).run(Number(row.id), sha256(token), now + ttlMs, now);
		db.exec('COMMIT;');
		return { ok: true, token, email: row.email };
	} catch (err) {
		db.exec('ROLLBACK;');
		throw err;
	}
}

type ResetRow = { id: number; user_id: number; expires_at: number };

function findReset(db: DatabaseSync, token: string): ResetRow | undefined {
	if (typeof token !== 'string' || token.length === 0) return undefined;
	return db
		.prepare('SELECT id, user_id, expires_at FROM password_resets WHERE token_hash = ?')
		.get(sha256(token)) as ResetRow | undefined;
}

export function verifyPasswordReset(db: DatabaseSync, token: string): boolean {
	const row = findReset(db, token);
	return Boolean(row && Number(row.expires_at) > Date.now());
}

export type ConsumeResetResult = { ok: true } | { ok: false; reason: string };

export function consumePasswordReset(
	db: DatabaseSync,
	token: string,
	newPassword: string
): ConsumeResetResult {
	if (typeof newPassword !== 'string' || newPassword.length < 8) {
		return { ok: false, reason: 'senha deve ter pelo menos 8 caracteres' };
	}
	const row = findReset(db, token);
	if (!row || Number(row.expires_at) <= Date.now()) {
		return { ok: false, reason: 'link inválido ou expirado' };
	}
	db.exec('BEGIN;');
	try {
		db.prepare('DELETE FROM password_resets WHERE user_id = ?').run(Number(row.user_id));
		db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
			hashPassword(newPassword),
			Date.now(),
			Number(row.user_id)
		);
		// Redefinir a senha encerra as sessões em todos os dispositivos.
		db.prepare('DELETE FROM sessions WHERE user_id = ?').run(Number(row.user_id));
		db.exec('COMMIT;');
		return { ok: true };
	} catch (err) {
		db.exec('ROLLBACK;');
		throw err;
	}
}

export function deleteExpiredPasswordResets(db: DatabaseSync): number {
	const result = db.prepare('DELETE FROM password_resets WHERE expires_at <= ?').run(Date.now());
	return Number(result.changes);
}
