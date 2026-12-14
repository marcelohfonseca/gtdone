import { describe, it, expect } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase, closeDatabase, type Database } from '../db/client.ts';
import { setupAccount, authenticate } from './account.ts';
import { createSession, getSession } from './sessions.ts';
import {
	createPasswordReset,
	verifyPasswordReset,
	consumePasswordReset,
	deleteExpiredPasswordResets
} from './reset.ts';

function freshDb(): Database {
	return openDatabase(join(mkdtempSync(join(tmpdir(), 'gtdone-auth-')), 'test.db'));
}

describe('recuperação de senha', () => {
	it('cria token para email cadastrado e falha para desconhecido', () => {
		const db = freshDb();
		try {
			setupAccount(db, 'eu@exemplo.com', 'senha1111');
			const ok = createPasswordReset(db, 'Eu@Exemplo.com');
			expect(ok.ok).toBe(true);
			if (!ok.ok) return;
			expect(ok.email).toBe('eu@exemplo.com');
			expect(ok.token.length).toBeGreaterThan(20);
			const unknown = createPasswordReset(db, 'outro@exemplo.com');
			expect(unknown.ok).toBe(false);
			expect(unknown).toEqual({ ok: false, reason: 'email não encontrado' });
		} finally {
			closeDatabase(db);
		}
	});

	it('rejeita email inválido', () => {
		const db = freshDb();
		try {
			setupAccount(db, 'eu@exemplo.com', 'senha1111');
			expect(createPasswordReset(db, 'sem-arroba').ok).toBe(false);
			expect(createPasswordReset(db, '').ok).toBe(false);
		} finally {
			closeDatabase(db);
		}
	});

	it('pedir de novo invalida o token anterior', () => {
		const db = freshDb();
		try {
			const account = setupAccount(db, 'eu@exemplo.com', 'senha1111');
			if (!account.ok) return;
			const first = createPasswordReset(db, 'eu@exemplo.com');
			if (!first.ok) return;
			const second = createPasswordReset(db, 'eu@exemplo.com');
			if (!second.ok) return;
			expect(second.token).not.toBe(first.token);
			expect(verifyPasswordReset(db, first.token)).toBe(false);
			expect(verifyPasswordReset(db, second.token)).toBe(true);
		} finally {
			closeDatabase(db);
		}
	});

	it('verify aceita token válido e rejeita expirado, desconhecido ou vazio', () => {
		const db = freshDb();
		try {
			setupAccount(db, 'eu@exemplo.com', 'senha1111');
			const valid = createPasswordReset(db, 'eu@exemplo.com');
			if (!valid.ok) return;
			expect(verifyPasswordReset(db, valid.token)).toBe(true);
			const expired = createPasswordReset(db, 'eu@exemplo.com', -1000);
			if (!expired.ok) return;
			expect(verifyPasswordReset(db, expired.token)).toBe(false);
			expect(verifyPasswordReset(db, 'nao-existe')).toBe(false);
			expect(verifyPasswordReset(db, '')).toBe(false);
		} finally {
			closeDatabase(db);
		}
	});

	it('consume redefine a senha e encerra as sessões', () => {
		const db = freshDb();
		try {
			const account = setupAccount(db, 'eu@exemplo.com', 'senha1111');
			if (!account.ok) return;
			const session = createSession(db, account.userId);
			const reset = createPasswordReset(db, 'eu@exemplo.com');
			if (!reset.ok) return;
			const result = consumePasswordReset(db, reset.token, 'novasenha2222');
			expect(result.ok).toBe(true);
			expect(authenticate(db, 'eu@exemplo.com', 'senha1111').ok).toBe(false);
			expect(authenticate(db, 'eu@exemplo.com', 'novasenha2222').ok).toBe(true);
			expect(getSession(db, session)).toBeNull();
		} finally {
			closeDatabase(db);
		}
	});

	it('consume é de uso único', () => {
		const db = freshDb();
		try {
			setupAccount(db, 'eu@exemplo.com', 'senha1111');
			const reset = createPasswordReset(db, 'eu@exemplo.com');
			if (!reset.ok) return;
			expect(consumePasswordReset(db, reset.token, 'novasenha2222').ok).toBe(true);
			const again = consumePasswordReset(db, reset.token, 'outrasenha3333');
			expect(again.ok).toBe(false);
			expect(again).toEqual({ ok: false, reason: 'link inválido ou expirado' });
		} finally {
			closeDatabase(db);
		}
	});

	it('rejeita senha curta sem consumir o token', () => {
		const db = freshDb();
		try {
			setupAccount(db, 'eu@exemplo.com', 'senha1111');
			const reset = createPasswordReset(db, 'eu@exemplo.com');
			if (!reset.ok) return;
			const result = consumePasswordReset(db, reset.token, 'curta');
			expect(result.ok).toBe(false);
			expect(result).toEqual({ ok: false, reason: 'senha deve ter pelo menos 8 caracteres' });
			expect(verifyPasswordReset(db, reset.token)).toBe(true);
			expect(consumePasswordReset(db, reset.token, 'novasenha2222').ok).toBe(true);
		} finally {
			closeDatabase(db);
		}
	});

	it('rejeita token expirado ou desconhecido', () => {
		const db = freshDb();
		try {
			setupAccount(db, 'eu@exemplo.com', 'senha1111');
			const expired = createPasswordReset(db, 'eu@exemplo.com', -1000);
			if (!expired.ok) return;
			expect(consumePasswordReset(db, expired.token, 'novasenha2222').ok).toBe(false);
			expect(consumePasswordReset(db, 'nao-existe', 'novasenha2222').ok).toBe(false);
			expect(authenticate(db, 'eu@exemplo.com', 'senha1111').ok).toBe(true);
		} finally {
			closeDatabase(db);
		}
	});

	it('deleteExpiredPasswordResets remove apenas as expiradas', () => {
		const db = freshDb();
		try {
			setupAccount(db, 'eu@exemplo.com', 'senha1111');
			const expired = createPasswordReset(db, 'eu@exemplo.com', -1000);
			if (!expired.ok) return;
			expect(deleteExpiredPasswordResets(db)).toBe(1);
			expect(verifyPasswordReset(db, expired.token)).toBe(false);
			const valid = createPasswordReset(db, 'eu@exemplo.com');
			if (!valid.ok) return;
			expect(deleteExpiredPasswordResets(db)).toBe(0);
			expect(verifyPasswordReset(db, valid.token)).toBe(true);
		} finally {
			closeDatabase(db);
		}
	});
});
