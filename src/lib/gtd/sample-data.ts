import type { DatabaseSync } from 'node:sqlite';
import { GtdError, startOfTodayUtc } from './core.ts';
import { addChecklistEntry, captureItem, completeItem, getItem, tx } from './items.ts';
import { createNamed, createSomedayCategory, getSetting, setNamedColor, setSetting } from './organize.ts';
import { createProject } from './projects.ts';
import { createGoal, linkGoal } from './goals.ts';

const DAY = 86_400_000;

// Primeiro acesso: a escolha entre itens de exemplo e banco vazio fica pendente
// até a decisão em /welcome; depois disso nunca mais aparece. A flag vive em
// settings, então "apagar todos os dados" a devolve ao estado pendente.
export const ONBOARDING_KEY = 'onboarding';
export const ONBOARDING_PENDING = 'pending';
export const ONBOARDING_DONE = 'done';

export function isOnboardingPending(db: DatabaseSync): boolean {
	return getSetting(db, ONBOARDING_KEY) === ONBOARDING_PENDING;
}

export function markOnboardingDone(db: DatabaseSync): void {
	setSetting(db, ONBOARDING_KEY, ONBOARDING_DONE);
}

export function markOnboardingPending(db: DatabaseSync): void {
	setSetting(db, ONBOARDING_KEY, ONBOARDING_PENDING);
}

// "Banco vazio" para efeito da semente: nada em items, projetos, áreas, objetivos,
// tags ou contatos. A mesma definição alimenta o guard daqui e o botão de gerar
// dados de exemplo em Preferências › Dados (que só habilita quando dá pra semear).
export function canSeedSampleData(db: DatabaseSync): boolean {
	const occupied = db
		.prepare(
			`SELECT (SELECT COUNT(*) FROM items) + (SELECT COUNT(*) FROM projects) + (SELECT COUNT(*) FROM areas)
			+ (SELECT COUNT(*) FROM goals) + (SELECT COUNT(*) FROM tags) + (SELECT COUNT(*) FROM contacts) AS c`
		)
		.get() as { c: number };
	return Number(occupied.c) === 0;
}

// Cria o conjunto de exemplo (dia a dia de um profissional em uma grande empresa)
// em uma única transação. Só nasce em banco vazio: /welcome só aparece para conta
// nova, mas a defesa fica aqui — decisões repetidas nunca duplicam.
export function seedSampleData(db: DatabaseSync, today = startOfTodayUtc()): number {
	if (!canSeedSampleData(db)) {
		throw new GtdError('já existem dados; os itens de exemplo só podem ser criados em um banco vazio');
	}

	return tx(db, () => {
		const area = (name: string, color: string) => {
			const id = createNamed(db, 'areas', name);
			setNamedColor(db, 'areas', id, color);
			return id;
		};
		const contact = (name: string) => createNamed(db, 'contacts', name);

		// Matizes nomeadas: cada tema traduz no seu tom (var(--hue-<nome>)).
		const trabalho = area('Trabalho', 'blue');
		const pessoal = area('Pessoal', 'green');
		const marina = contact('Marina Duarte');
		const rafael = contact('Rafael Costa');
		const cliente = contact('Ana Beatriz Ramos');
		const aprendizado = createSomedayCategory(db, 'Aprendizado');
		const viagens = createSomedayCategory(db, 'Viagens');

		const lideranca = createGoal(db, {
			name: 'Crescer para uma vaga de liderança técnica',
			description: 'Conquistar espaço como referência técnica antes da próxima janela de promoção.',
			areaId: trabalho,
			dueAt: today + 180 * DAY
		});
		createGoal(db, {
			name: 'Rotina pessoal mais leve',
			description: 'Menos pendências domésticas acumuladas, mais tempo livre de verdade.',
			areaId: pessoal
		});

		// Projeto prioritário, sequencial: um passo de cada vez.
		const migracao = createProject(
			db,
			{
				name: 'Migração do sistema legado para a nuvem',
				desiredOutcome: 'Faturamento rodando na nuvem com deploy automatizado',
				notes: 'Projeto prioritário do trimestre. A janela de migração precisa acontecer sem parar a operação.',
				areaId: trabalho,
				executionMode: 'sequential',
				dueAt: today + 21 * DAY
			},
			today
		);
		const dependencias = captureItem(
			db,
			{ title: 'Levantar dependências do módulo de faturamento', projectId: migracao, state: 'next', tags: 'computador' },
			today
		);
		completeItem(db, dependencias, today);
		const plano = captureItem(
			db,
			{
				title: 'Escrever o plano de migração por etapas',
				projectId: migracao,
				state: 'next',
				tags: 'computador',
				energy: 'high',
				minutes: 90
			},
			today
		);
		addChecklistEntry(db, plano, 'Mapear os serviços envolvidos');
		addChecklistEntry(db, plano, 'Definir a ordem das etapas');
		addChecklistEntry(db, plano, 'Revisar o plano com a Marina');
		captureItem(
			db,
			{ title: 'Reunião de alinhamento com a equipe de infraestrutura', projectId: migracao, state: 'scheduled', startsAt: today + 2 * DAY, tags: 'reunião' },
			today
		);
		captureItem(db, { title: 'Configurar o pipeline de deploy', projectId: migracao, state: 'later', tags: 'computador' }, today);
		captureItem(
			db,
			{ title: 'Criar as credenciais de acesso no provedor', projectId: migracao, state: 'waiting', contactId: rafael, startsAt: today + 3 * DAY },
			today
		);

		const campanha = createProject(
			db,
			{
				name: 'Campanha de lançamento do Q1',
				desiredOutcome: 'Campanha no ar com métricas acompanhadas semanalmente',
				areaId: trabalho,
				dueAt: today + 14 * DAY
			},
			today
		);
		captureItem(
			db,
			{ title: 'Aprovar os textos com a Marina', projectId: campanha, state: 'waiting', contactId: marina, startsAt: today },
			today
		);
		captureItem(db, { title: 'Separar o orçamento de mídia paga', projectId: campanha, state: 'next', dueAt: today, minutes: 30 }, today);
		captureItem(db, { title: 'Briefing das artes com a agência', projectId: campanha, state: 'next', tags: 'computador' }, today);
		const kickoff = captureItem(db, { title: 'Agendar a reunião de kickoff', projectId: campanha, state: 'next', tags: 'reunião' }, today);
		completeItem(db, kickoff, today);

		const certificacao = createProject(
			db,
			{
				name: 'Certificação de arquitetura de software',
				desiredOutcome: 'Certificação conquistada dentro da janela de promoção',
				areaId: trabalho,
				dueAt: today + 90 * DAY
			},
			today
		);
		linkGoal(db, lideranca, { projectId: certificacao });
		captureItem(db, { title: 'Matricular no exame', projectId: certificacao, state: 'next', tags: 'computador' }, today);
		captureItem(db, { title: 'Fechar um cronograma de estudos', projectId: certificacao, state: 'next' }, today);

		// Projeto encerrado: dá vida ao Diário na primeira visita.
		const onboardingEstagiario = createProject(
			db,
			{ name: 'Onboarding do novo estagiário', desiredOutcome: 'Primeira semana concluída com acesso a tudo', areaId: trabalho },
			today
		);
		const material = captureItem(
			db,
			{ title: 'Preparar o material da primeira semana', projectId: onboardingEstagiario, state: 'next', tags: 'computador' },
			today
		);
		completeItem(db, material, today);
		db.prepare("UPDATE projects SET state = 'completed', completed_at = ?, updated_at = ? WHERE id = ?").run(
			getItem(db, material).completedAt,
			Date.now(),
			onboardingEstagiario
		);

		createProject(db, { name: 'Reorganizar as fotos da família', areaId: pessoal, state: 'later' }, today);
		createProject(
			db,
			{ name: 'Viagem para Portugal', notes: 'Roteiro de 10 dias no verão europeu, com Lisboa como base.', areaId: pessoal, state: 'someday', somedayCategoryId: viagens },
			today
		);

		// Captura ainda sem classificação: a Entrada nasce com o que esperar dela.
		captureItem(db, { title: 'Responder ao convite da conferência' }, today);
		captureItem(db, { title: 'Ideia: automatizar o relatório de horas' }, today);
		captureItem(db, { title: 'Perguntar à Letícia sobre o reajuste do plano de saúde' }, today);
		captureItem(db, { title: 'Presente de aniversário para o pai' }, today);

		// Ações soltas, em várias listas.
		const apresentacao = captureItem(
			db,
			{
				title: 'Preparar a apresentação da reunião geral',
				state: 'next',
				areaId: trabalho,
				tags: 'reunião',
				starred: true,
				dueAt: today + 2 * DAY,
				minutes: 45,
				energy: 'high'
			},
			today
		);
		addChecklistEntry(db, apresentacao, 'Definir os três destaques do trimestre');
		addChecklistEntry(db, apresentacao, 'Montar os slides');
		addChecklistEntry(db, apresentacao, 'Ensaiar o roteiro');
		captureItem(db, { title: 'Ler a proposta comercial do fornecedor', state: 'next', tags: 'computador', minutes: 20, energy: 'low' }, today);
		captureItem(db, { title: 'Pagar o boleto do condomínio', state: 'next', areaId: pessoal, tags: 'casa', dueAt: today + DAY }, today);
		captureItem(db, { title: 'Retorno do orçamento da gráfica', state: 'waiting', contactId: cliente, startsAt: today + 5 * DAY }, today);
		captureItem(db, { title: 'Renovar a licença da ferramenta de design', state: 'scheduled', startsAt: today + 5 * DAY, areaId: trabalho }, today);
		captureItem(db, { title: 'Consulta de dentista', state: 'scheduled', startsAt: today + 9 * DAY, areaId: pessoal }, today);
		captureItem(db, { title: 'Aprender a tocar violão', state: 'someday', areaId: pessoal, somedayCategoryId: aprendizado }, today);
		captureItem(db, { title: 'Fazer um curso de storytelling', state: 'someday', somedayCategoryId: aprendizado }, today);
		captureItem(db, { title: 'Correr uma meia maratona', state: 'someday', areaId: pessoal }, today);

		// Recorrência semanal: vence hoje, entra no Foco e renasce ao concluir.
		captureItem(
			db,
			{ title: 'Enviar o relatório semanal de status', state: 'next', areaId: trabalho, tags: 'computador', dueAt: today, recurrence: 'weekly:1' },
			today
		);

		// Referências: kind reference basta — ficam só na página Referências
		// (o estado interno é 'inbox'; o capturar ignora o estado pedido).
		captureItem(
			db,
			{ kind: 'reference', title: 'Política de trabalho remoto da empresa', notes: 'Portal interno › RH › Políticas. Revisão semestral.', areaId: trabalho },
			today
		);
		captureItem(
			db,
			{ kind: 'reference', title: 'Contatos do suporte do provedor cloud', notes: 'Plano enterprise: suporte@provedor.example.' },
			today
		);

		const vpn = captureItem(db, { title: 'Atualizar a senha do VPN', state: 'next', areaId: trabalho, tags: 'computador' }, today);
		completeItem(db, vpn, today);

		return Number((db.prepare('SELECT COUNT(*) AS c FROM items').get() as { c: number }).c);
	});
}
