import { describe, it, expect } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { runMigrations } from '#lib/db/migrations.ts';
import {
	seedSampleData,
	canSeedSampleData,
	isOnboardingPending,
	markOnboardingDone,
	markOnboardingPending
} from './sample-data.ts';
import { captureItem, getItem, listItems, listReferences, searchItems } from './items.ts';
import { listProjects } from './projects.ts';
import { listNamed } from './organize.ts';
import { goalLinks, listGoals } from './goals.ts';
import { clearData } from './portability.ts';
import { GtdError } from './core.ts';

const DAY = 86_400_000;
const TODAY = Date.UTC(2025, 5, 10); // terça-feira

function memDb() {
	const db = new DatabaseSync(':memory:');
	db.exec('PRAGMA foreign_keys = ON;');
	runMigrations(db);
	return db;
}

describe('onboarding', () => {
	it('flag pendente só vale até a decisão', () => {
		const db = memDb();
		expect(isOnboardingPending(db)).toBe(false);
		markOnboardingPending(db);
		expect(isOnboardingPending(db)).toBe(true);
		markOnboardingDone(db);
		expect(isOnboardingPending(db)).toBe(false);
	});
});

describe('itens de exemplo', () => {
	it('canSeedSampleData reflete "banco vazio" (mesma regra do guard e do botão de Preferências)', () => {
		const db = memDb();
		expect(canSeedSampleData(db)).toBe(true);
		captureItem(db, { title: 'qualquer coisa' }, TODAY);
		expect(canSeedSampleData(db)).toBe(false);
		expect(() => seedSampleData(db, TODAY)).toThrow(GtdError);
	});

	it('não nasce sobre dados existentes (defesa contra decisões repetidas)', () => {
		const db = memDb();
		expect(() => seedSampleData(db, TODAY)).not.toThrow();
		expect(canSeedSampleData(db)).toBe(false);
		expect(() => seedSampleData(db, TODAY)).toThrow(GtdError);

		const outro = memDb();
		captureItem(outro, { title: 'qualquer coisa' }, TODAY);
		expect(() => seedSampleData(outro, TODAY)).toThrow(GtdError);
	});

	it('povoa áreas, listas, projetos e objetivo', () => {
		const db = memDb();
		const created = seedSampleData(db, TODAY);
		expect(created).toBeGreaterThan(20);

		// Áreas com cor; contatos e contextos nasceram pelo caminho.
		const areas = listNamed(db, 'areas');
		expect(areas.map((a) => a.name)).toEqual(['Trabalho', 'Pessoal']);
		expect(areas.every((a) => a.color)).toBe(true);
		expect(listNamed(db, 'contacts').map((c) => c.name)).toContain('Marina Duarte');

		// Captura sem classificação: a Entrada tem o que processar.
		expect(listItems(db, 'inbox', undefined, TODAY)).toHaveLength(4);

		// Aguardando tem dono e data de acompanhamento; a de hoje entra no Foco.
		const waiting = listItems(db, 'waiting', undefined, TODAY);
		expect(waiting.length).toBeGreaterThan(0);
		expect(waiting.every((i) => i.contactId != null && i.startsAt != null)).toBe(true);
		const focus = listItems(db, 'focus', undefined, TODAY);
		expect(focus.some((i) => i.title === 'Aprovar os textos com a Marina')).toBe(true);

		// Recorrência semanal vencendo hoje: entra no Foco com as demais do dia.
		const relatorio = focus.find((i) => i.title === 'Enviar o relatório semanal de status');
		expect(relatorio?.recurrence).toBe('weekly:1');

		// Projeto sequencial com próxima ação; um encerrado povoa o Diário.
		const migracao = listProjects(db, ['active'], undefined, TODAY).find((p) => p.name.startsWith('Migração'));
		expect(migracao?.executionMode).toBe('sequential');
		expect(migracao?.nextAction).toBe('Escrever o plano de migração por etapas');
		expect(listProjects(db, ['completed'], undefined, TODAY).map((p) => p.name)).toContain('Onboarding do novo estagiário');

		// Objetivo com projeto vinculado; referências seguem a convenção do Processar.
		const goals = listGoals(db);
		expect(goals).toHaveLength(2);
		expect(goalLinks(db, goals[0].id).projects.map((p) => p.name)).toContain('Certificação de arquitetura de software');
		const refs = listReferences(db, '', undefined);
		expect(refs).toHaveLength(2);
		// Referências guardam 'inbox' (estado interno) e não vazam para as listas.
		expect(refs.every((r) => r.state === 'inbox')).toBe(true);

		// O FTS acompanhou a criação: a busca acha o que foi semeado.
		expect(searchItems(db, 'relatório semanal').some((i) => i.title === 'Enviar o relatório semanal de status')).toBe(true);
	});

	it('estrela, checklist e Diário dão vida às telas', () => {
		const db = memDb();
		seedSampleData(db, TODAY);
		const apresentacao = listItems(db, 'next', undefined, TODAY).find(
			(i) => i.title === 'Preparar a apresentação da reunião geral'
		);
		expect(apresentacao?.starred).toBe(true);
		expect(apresentacao?.checklist).toHaveLength(3);
		const plano = listItems(db, 'next', undefined, TODAY).find((i) => i.title === 'Escrever o plano de migração por etapas');
		expect(plano?.checklist).toHaveLength(3);
		expect(listItems(db, 'logbook', undefined, TODAY + 30 * DAY).length).toBeGreaterThan(3);
	});

	it('prazos e agendamentos ficam relativos ao dia recebido', () => {
		const db = memDb();
		seedSampleData(db, TODAY);
		const proximas = listItems(db, 'next', undefined, TODAY);
		expect(proximas.some((i) => i.dueAt === TODAY)).toBe(true);
		expect(proximas.some((i) => i.dueAt === TODAY + DAY)).toBe(true);
		const agendadas = listItems(db, 'scheduled', undefined, TODAY);
		expect(agendadas.every((i) => (i.startsAt ?? 0) > TODAY)).toBe(true);
		expect(agendadas.some((i) => i.title === 'Consulta de dentista')).toBe(true);
	});

	it('apagar tudo devolve o onboarding pendente e o banco volta a ser semeável', () => {
		const db = memDb();
		seedSampleData(db, TODAY);
		markOnboardingDone(db);
		clearData(db);
		expect(isOnboardingPending(db)).toBe(false);
		expect(listItems(db, 'inbox', undefined, TODAY)).toHaveLength(0);
		expect(() => getItem(db, 1)).toThrow(GtdError);

		const nova = TODAY + 30 * DAY;
		expect(() => seedSampleData(db, nova)).not.toThrow();
		// A semente respeita o "hoje" recebido: as agendadas ficam no futuro dele.
		const agendadas = listItems(db, 'scheduled', undefined, nova);
		expect(agendadas.some((i) => i.title.includes('infraestrutura'))).toBe(true);
		expect(agendadas.every((i) => (i.startsAt ?? 0) > nova)).toBe(true);
	});
});
