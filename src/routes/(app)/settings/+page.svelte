<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '#lib/components/Icon.svelte';
	import MenuSelect from '#lib/components/MenuSelect.svelte';
	import { playCompleteSound } from '#lib/client/sounds.ts';
	import { usePrefs, useT } from '#lib/prefs-context.ts';
	import { ACCENTS, type PrefKey } from '#lib/gtd/preferences.ts';
	import { SHORTCUTS } from '#lib/shortcuts.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const prefs = usePrefs();
	const t = useT();

	type Field = { key: PrefKey; label: string; hint?: string; options: [string, string][] };

	function applyPref(name: string, value: string) {
		const root = document.documentElement;
		if (name === 'density') root.dataset.density = value;
		// Kebab-case para casar com o atributo renderizado pelo hooks.server.
		else if (name === 'contentAlignment') root.setAttribute('data-content-alignment', value);
		else if (name === 'accent') root.dataset.accent = value;
		else if (name === 'theme') root.dataset.theme = value;
		else if (name === 'lang') root.lang = value;
		// Prévia: mudar o som da celebração já o toca, sem precisar concluir nada.
		else if (name === 'completeSound' && value !== 'off') playCompleteSound(value);
	}

	// Escolha num MenuSelect: aplica ao vivo e persiste (o input oculto já vem atualizado).
	function pick(key: PrefKey, value: string) {
		applyPref(key, value);
		formEl?.requestSubmit();
	}

	const ACCENT_LABEL: Record<string, string> = {
		green: 'Verde',
		blue: 'Azul',
		purple: 'Roxo',
		pink: 'Rosa',
		red: 'Vermelho',
		orange: 'Laranja',
		yellow: 'Amarelo',
		teal: 'Turquesa',
		gray: 'Cinza'
	};

	// Amostras fiéis de cada tema (fundo + matiz verde): prévia sem sair do painel.
	// "Sistema" mostra claro/escuro divididos.
	const THEME_PREVIEW: Record<string, [string, string]> = {
		system: ['linear-gradient(135deg, #f6f7f9 50%, #15171c 50%)', 'transparent'],
		light: ['#f6f7f9', '#1b7f5c'],
		dark: ['#15171c', '#4fb98a'],
		'catppuccin-latte': ['#eff1f5', '#40a02f'],
		'catppuccin-frappe': ['#303446', '#a6d189'],
		'catppuccin-macchiato': ['#24273a', '#a6da95'],
		'catppuccin-mocha': ['#1e1e2e', '#a6e3a1'],
		dracula: ['#282a36', '#50fa7b'],
		'tokyo-night': ['#1a1b26', '#9ece6a'],
		'tokyo-night-storm': ['#24283b', '#7aa2f7'],
		'tokyo-night-day': ['#e1e2e7', '#2e7de0']
	};

	const TABS: { id: string; label: string; fields: Field[] }[] = [
		{
			id: 'appearance',
			label: 'Aparência',
			fields: [
				{
					key: 'theme',
					label: 'Tema',
					options: [
						['system', 'Seguir o sistema'],
						['light', 'Claro'],
						['dark', 'Escuro'],
						['catppuccin-latte', 'Catppuccin Latte'],
						['catppuccin-frappe', 'Catppuccin Frappé'],
						['catppuccin-macchiato', 'Catppuccin Macchiato'],
						['catppuccin-mocha', 'Catppuccin Mocha'],
						['dracula', 'Dracula'],
						['tokyo-night', 'Tokyo Night'],
						['tokyo-night-storm', 'Tokyo Night Storm'],
						['tokyo-night-day', 'Tokyo Night Day']
					]
				},
				{ key: 'density', label: 'Densidade', options: [['normal', 'Normal'], ['compact', 'Compacta']] },
				{ key: 'contentAlignment', label: 'Alinhamento do conteúdo', options: [['center', 'Centralizado'], ['left', 'Alinhado à esquerda']] }
			]
		},
		{
			id: 'region',
			label: 'Idioma e formato',
			fields: [
				{ key: 'lang', label: 'Idioma', options: [['pt-BR', 'Português (Brasil)'], ['en-US', 'English (US)']] },
				{ key: 'dateFormat', label: 'Formato de data', options: [['dmy', '02/11/2026 (dia/mês/ano)'], ['mdy', '11/02/2026 (mês/dia/ano)'], ['ymd', '2026-11-02 (ISO)']] },
				{ key: 'weekStart', label: 'Semana começa em', hint: 'Define o fim de "Esta semana" nos filtros de prazo.', options: [['monday', 'Segunda-feira'], ['sunday', 'Domingo']] },
				{ key: 'dueDisplay', label: 'Prazos', options: [['relative', 'Relativo (Hoje, Amanhã)'], ['absolute', 'Data absoluta']] }
			]
		},
		{
			id: 'workflow',
			label: 'Fluxo de trabalho',
			fields: [
				{ key: 'rapidEntry', label: 'Entrada rápida', options: [['show', 'Mostrar'], ['hide', 'Ocultar']] },
				{ key: 'completedPosition', label: 'Itens concluídos em projetos', options: [['bottom', 'Mover para o fim da lista'], ['inplace', 'Manter na posição']] },
				{ key: 'inboxArea', label: 'Entrada e áreas', hint: 'Ao mover da Entrada com uma área filtrada.', options: [['keep', 'Mover sem atribuir área'], ['assign', 'Atribuir à área atual']] },
				{ key: 'unassignedUnderFilter', label: 'Filtro global de área', options: [['hidden', 'Ocultar itens sem área'], ['visible', 'Manter itens sem área visíveis']] }
			]
		},
		{
			id: 'sidebar',
			label: 'Barra lateral',
			fields: [
				{ key: 'counts', label: 'Contadores', hint: 'Padrão mostra Entrada, Aguardando, Foco e itens vencidos em Projetos.', options: [['attention', 'Padrão'], ['all', 'Mostrar todos']] },
				{ key: 'focusPosition', label: 'Posição do Foco', options: [['top', 'Topo'], ['bottom', 'Abaixo das listas']] },
				{ key: 'sequentialSidebar', label: 'Projetos sequenciais na barra', options: [['on', 'Mostrar'], ['off', 'Ocultar']] }
			]
		},
		{
			id: 'lists',
			label: 'Listas e visualizações',
			fields: [
				{ key: 'reference', label: 'Referência', options: [['show', 'Mostrar'], ['hide', 'Ocultar']] },
				{ key: 'later', label: 'Depois', options: [['on', 'Ativar'], ['off', 'Desativar']] },
				{ key: 'waiting', label: 'Aguardando', options: [['on', 'Ativar'], ['off', 'Desativar']] },
				{ key: 'calendar', label: 'Calendário', options: [['on', 'Ativar'], ['off', 'Desativar']] },
				{ key: 'kanban', label: 'Kanban', hint: 'Desativar só oculta o menu; os quadros criados são mantidos.', options: [['on', 'Ativar'], ['off', 'Desativar']] },
				{
					key: 'listGroupLimit',
					label: 'Itens por grupo nas listas',
					hint: 'Máximo de ações exibidas por grupo antes de "Mostrar mais".',
					options: [
						['3', '3 (padrão)'],
						['5', '5'],
						['10', '10'],
						['15', '15'],
						['0', 'Sem limite']
					]
				},
				{
					key: 'projectGroupLimit',
					label: 'Itens por grupo em projetos e objetivos',
					hint: 'Máximo de ações por grupo na página de um projeto ou objetivo.',
					options: [
						['3', '3 (padrão)'],
						['5', '5'],
						['10', '10'],
						['15', '15'],
						['0', 'Sem limite']
					]
				}
			]
		},
		{
			id: 'celebration',
			label: 'Celebração',
			fields: [
				{
					key: 'completeSound',
					label: 'Som ao concluir',
					hint: 'Toca ao concluir ações, projetos e objetivos. Mudar a opção aqui já toca o som.',
					options: [
						['off', 'Desativado'],
						['ding', 'Ding'],
						['pop', 'Pop'],
						['chime', 'Sininhos']
					]
				},
				{
					key: 'completeConfetti',
					label: 'Confete em projetos e objetivos',
					hint: 'Uma celebração curta ao concluir um projeto ou objetivo.',
					options: [
						['off', 'Desativado'],
						['on', 'Ativar']
					]
				}
			]
		},
		{ id: 'shortcuts', label: 'Atalhos', fields: [] },
		{ id: 'data', label: 'Dados', fields: [] },
		{ id: 'integrations', label: 'Integrações', fields: [] }
	];

	let tab = $state('appearance');
	let formEl: HTMLFormElement | undefined = $state();
	const current = $derived(TABS.find((x) => x.id === tab)!);
</script>

<svelte:head><title>{t('Preferências')} · GTDone</title></svelte:head>

<h1 class="titled"><Icon name="gear" size={24} />{t('Preferências')}</h1>

<div class="layout">
	<nav aria-label={t('Seções')}>
		{#each TABS as tb (tb.id)}
			<button class:active={tab === tb.id} onclick={() => (tab = tb.id)}>{t(tb.label)}</button>
		{/each}
	</nav>

	{#if tab === 'data'}
		<div class="data">
			<section>
				<h3>{t('Exportar e importar')}</h3>
				<p><a class="btn" href="/settings/export" download>{t('Baixar exportação (JSON)')}</a></p>
				<small>{t('Inclui itens, projetos, áreas, tags, contatos, checklists, recorrências, notas e histórico. Não inclui conta, sessões nem segredos de integração.')}</small>
				<form method="POST" enctype="multipart/form-data" use:enhance={() => ({ update }) => update({ reset: false })}>
					<label class="field">
						<span>{t('Arquivo de exportação')}</span>
						<input type="file" name="file" accept="application/json,.json" required />
					</label>
					<label class="check"><input type="checkbox" name="confirm" value="yes" /> {t('Entendo que isto substitui todos os dados atuais (um backup é criado antes)')}</label>
					<div class="row">
						<button type="submit" class="ghost" formaction="?/validateImport">{t('Só validar')}</button>
						<button type="submit" formaction="?/importData">{t('Importar')}</button>
					</div>
					{#if form?.section === 'import'}
						{#if form.error}<p class="error">{t.msg(form.error)}</p>{:else if form.message}<p class="ok">{t(form.message)}</p>{/if}
					{/if}
				</form>
				<small>{t('Arquivos grandes exigem aumentar')} <code>BODY_SIZE_LIMIT</code> {t('do servidor Node.')}</small>
			</section>

			<section>
				<h3>{t('Histórico e lixeira')}</h3>
				<form method="POST" action="?/save" use:enhance={() => ({ update }) => update({ reset: false })}>
					<label class="field">
						<span>{t('Diário: apagar concluídos há mais de (dias)')}</span>
						<input type="number" name="retentionDays" min="0" max="3650" value={data.retentionDays} />
						<small>{t('Use 0 para guardar tudo. A limpeza é permanente e roda ao abrir o app.')}</small>
					</label>
					<label class="field">
						<span>{t('Lixeira: excluir automaticamente após (dias)')}</span>
						<input type="number" name="trashRetentionDays" min="0" max="3650" value={data.trashRetentionDays} />
						<small>{t('Padrão 30. Use 0 para guardar tudo. A limpeza é permanente e roda ao abrir o app.')}</small>
					</label>
					<button type="submit">{t('Salvar')}</button>
				</form>
				{#if form?.section === 'prefs' && form.error}<p class="error">{t.msg(form.error)}</p>{/if}
				{#if form?.section === 'prefs' && form.ok}<p class="ok">{t('Salvo.')}</p>{/if}
			</section>

			<section>
				<h3>{t('Itens de exemplo')}</h3>
				<p>
					{t('O mesmo conjunto do primeiro acesso: o dia a dia de um profissional em uma grande empresa — áreas, contatos, projetos, ações em todas as listas, uma recorrência e um objetivo — para explorar cada recurso com dados reais.')}
				</p>
				<form method="POST" action="?/seedSample" use:enhance={() => ({ update }) => update({ reset: false })}>
					<button type="submit" disabled={!data.canSeed}>{t('Gerar dados de exemplo')}</button>
					{#if form?.section === 'seed'}
						{#if form.error}<p class="error">{t.msg(form.error)}</p>{:else if form.message}<p class="ok">{t(form.message)}</p>{/if}
					{/if}
				</form>
				{#if data.canSeed}
					<small>{t('Só pode ser gerado enquanto os dados estão vazios.')}</small>
				{:else}
					<small>{t('Só pode ser gerado com os dados vazios — use "Apagar todos os dados" abaixo para recomeçar com eles.')}</small>
				{/if}
			</section>

			<section>
				<h3>{t('Apagar todos os dados')}</h3>
				<p class="error">
					{t('Alerta: faça backup antes de prosseguir — baixe a exportação acima ou copie o arquivo do banco. Não há como desfazer.')}
				</p>
				<form method="POST" action="?/resetData" use:enhance={() => ({ update }) => update({ reset: false })}>
					<label class="check">
						<input type="checkbox" name="confirm" value="yes" />
						{t('Entendo que itens, projetos, áreas, tags, contatos, objetivos, quadros, capas e preferências serão apagados. A conta de acesso e as integrações de email são mantidas.')}
					</label>
					<button
						type="submit"
						class="danger"
						onclick={(e) => { if (!confirm(t('Apagar TODOS os dados do app e voltar ao estado inicial? Não há como desfazer.'))) e.preventDefault(); }}
					>
						{t('Apagar tudo e recomeçar')}
					</button>
					{#if form?.section === 'reset'}{#if form.error}<p class="error">{t.msg(form.error)}</p>{/if}{/if}
				</form>
				<small>{t('Um backup automático é criado no servidor antes da exclusão, e o app volta a oferecer os itens de exemplo.')}</small>
			</section>
		</div>
	{:else if tab === 'integrations'}
		<div class="data">
			<section>
				<h3>{t('Captura por email')}</h3>
				<small>{t('Um serviço de recebimento de email (Postmark, Cloudflare Email Worker, n8n…) deve enviar um POST JSON')} <code>{'{from, subject, text}'}</code> {t('para')} <code>/api/inbound-email</code> {t('com o cabeçalho')} <code>Authorization: Bearer &lt;token&gt;</code>. {t('Assunto vira título, corpo vira notas, em Entrada.')}</small>
				<form method="POST" action="?/genToken" use:enhance={() => ({ update }) => update({ reset: false })}>
					<div class="row">
						<span>{data.inbound.hasToken ? t('Token ativo.') : t('Nenhum token ativo.')}</span>
						<button type="submit" class="ghost" onclick={(e) => { if (data.inbound.hasToken && !confirm(t('Gerar um novo token invalida o anterior. Continuar?'))) e.preventDefault(); }}>{data.inbound.hasToken ? t('Gerar novo token') : t('Gerar token')}</button>
						{#if data.inbound.hasToken}<button type="submit" class="ghost" formaction="?/revokeToken">{t('Revogar')}</button>{/if}
					</div>
				</form>
				{#if form?.section === 'email' && form.token}
					<p class="ok">{t('Copie agora; ele não será exibido de novo:')}</p>
					<code class="token">{form.token}</code>
				{/if}
				<form method="POST" action="?/saveSenders" use:enhance={() => ({ update }) => update({ reset: false })}>
					<label class="field">
						<span>{t('Remetentes autorizados (separados por vírgula)')}</span>
						<input name="senders" value={data.inbound.senders.join(', ')} placeholder="voce@exemplo.com" />
						<small>{t('Sem remetentes cadastrados, nada é aceito. O token é a proteção principal: o campo “From” de um email pode ser forjado.')}</small>
					</label>
					<button type="submit">{t('Salvar remetentes')}</button>
				</form>
				{#if form?.section === 'email' && form.error}<p class="error">{t.msg(form.error)}</p>{/if}
			</section>

			<section>
				<h3>{t('Email periódico do Foco')}</h3>
				{#if !data.digest.smtp}
					<p class="error">SMTP não configurado. Defina <code>GTDONE_SMTP_URL</code> e <code>GTDONE_MAIL_FROM</code> no ambiente do servidor.</p>
				{/if}
				<form method="POST" action="?/saveDigest" use:enhance={() => ({ update }) => update({ reset: false })}>
					<label class="check"><input type="checkbox" name="enabled" checked={data.digest.config.enabled} /> {t('Enviar o Foco por email')}</label>
					<fieldset class="days">
						<legend>{t('Dias')}</legend>
						{#each ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as d, i (i)}
							<label class="check"><input type="checkbox" name="days" value={i} checked={data.digest.config.days.includes(i)} /> {t(d)}</label>
						{/each}
					</fieldset>
					<label class="field"><span>{t('Horário (do servidor)')}</span><input type="time" name="time" value={data.digest.config.time} required /></label>
					<label class="field"><span>{t('Destinatário')}</span><input type="email" name="to" value={data.digest.config.to} /></label>
					<div class="row">
						<button type="submit">{t('Salvar')}</button>
						<button type="submit" class="ghost" formaction="?/sendDigest" disabled={!data.digest.smtp}>{t('Enviar teste agora')}</button>
					</div>
				</form>
				{#if form?.section === 'digest'}
					{#if form.error}<p class="error">{t.msg(form.error)}</p>{:else if form.message}<p class="ok">{form.message}</p>{:else if form.ok}<p class="ok">{t('Salvo.')}</p>{/if}
				{/if}
				<small>
					{t('Último envio')}: {data.digest.status.lastSent ?? t('nunca')}.
					Falhas são tentadas até 3 vezes por dia, a cada 15 minutos.
				</small>
				{#if data.digest.status.error}<p class="error">Última falha ({data.digest.status.attempts}ª tentativa): {data.digest.status.error}</p>{/if}
			</section>
		</div>
	{/if}

	<form method="POST" action="?/save" use:enhance={() => ({ update }) => update({ reset: false })} bind:this={formEl} onchange={(e) => { const el = e.target as HTMLInputElement; applyPref(el.name, el.value); formEl?.requestSubmit(); }} hidden={tab === 'data' || tab === 'integrations'}>
		{#each TABS as tb (tb.id)}
			<section hidden={tab !== tb.id}>
				{#if tb.id === 'appearance'}
					<fieldset class="accents">
						<legend>{t('Cor de destaque')}</legend>
						{#each ACCENTS as a (a)}
							<label class="swatch" title={t(ACCENT_LABEL[a])}>
								<input type="radio" name="accent" value={a} checked={prefs().accent === a} />
								<span data-accent={a}></span>
							</label>
						{/each}
					</fieldset>
				{/if}
				{#each tb.fields as f (f.key)}
					{#if f.key === 'theme'}
						<!-- Tema em grupo de pílulas (radios): as setas percorrem as opções e CADA passo
						     dispara change (nativo em radiogroups), aplica ao vivo e persiste — um select
						     nativo não dispara nada enquanto o dropdown está aberto. -->
						<fieldset class="themes" role="radiogroup" aria-label={t(f.label)}>
							<legend>{t(f.label)}</legend>
							{#each f.options as [v, text] (v)}
								<label class="pill" title={t(text)}>
									<input type="radio" name="theme" value={v} checked={prefs().theme === v} />
									<span class="prev" style:background={THEME_PREVIEW[v][0]}><i style:background={THEME_PREVIEW[v][1]}></i></span>
									<span class="txt">{t(text)}</span>
								</label>
							{/each}
						</fieldset>
					{:else}
						<div class="field">
							<span>{t(f.label)}</span>
							<MenuSelect name={f.key} label={f.label} value={prefs()[f.key]} options={f.options} onpick={(v) => pick(f.key, v)} />
							{#if f.hint}<small>{t(f.hint)}</small>{/if}
						</div>
					{/if}
				{/each}
				{#if tb.id === 'lists'}
					<small>{t('Desativar oculta a lista do menu lateral; os itens e quadros existentes são mantidos.')}</small>
				{/if}
			</section>
		{/each}
		{#if tab === 'shortcuts'}
			<table>
				<tbody>
					{#each SHORTCUTS as s (s.keys)}
						<tr><td><kbd>{s.keys}</kbd></td><td>{t(s.label)}</td></tr>
					{/each}
				</tbody>
			</table>
		{/if}
		{#if form?.section === 'prefs' && form.error}<p class="error">{t.msg(form.error)}</p>{/if}
		{#if form?.section === 'prefs' && form.ok}<p class="muted">{t('Salvo automaticamente.')}</p>{/if}
	</form>
</div>

<style>
	.layout {
		display: flex;
		gap: 1.75rem;
		align-items: flex-start;
	}
	nav {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		/* Largura fixa: o negrito da aba ativa não pode alargar a coluna
		   e empurrar a caixa de conteúdo de um lado para o outro. */
		width: 13rem;
		flex: none;
	}
	nav button {
		text-align: left;
		background: none;
		border: none;
		color: inherit;
		padding: 0.5rem 0.75rem;
		border-radius: 0.4rem;
		cursor: pointer;
	}
	nav button.active {
		background: var(--surface-2);
		font-weight: 600;
	}
	/* Largura única da coluna de conteúdo: todas as abas alinham igual ao lado do menu. */
	form {
		flex: 1;
		max-width: 32rem;
	}
	section {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}
	section[hidden] {
		display: none;
	}
	.field {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}
	small,
	.muted {
		color: var(--muted);
		font-size: 0.85rem;
	}
	.accents {
		border: none;
		padding: 0;
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
	.accents legend {
		margin-bottom: 0.4rem;
	}
	/* Tema: pílulas com amostra fiel (fundo + matiz verde); setas do radiogroup aplicam ao vivo. */
	.themes {
		border: none;
		padding: 0;
		margin: 0;
		display: flex;
		gap: 0.4rem;
		flex-wrap: wrap;
	}
	.themes legend {
		margin-bottom: 0.4rem;
	}
	.pill {
		position: relative;
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.22rem 0.65rem;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--surface);
		cursor: pointer;
		font-size: 0.85rem;
		color: var(--text);
	}
	.pill input {
		position: absolute;
		opacity: 0;
	}
	.pill:has(input:checked) {
		background: var(--accent);
		border-color: var(--accent);
		color: var(--on-accent);
	}
	.pill:has(input:focus-visible) {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
	}
	.prev {
		flex: none;
		width: 1.15rem;
		height: 1.15rem;
		border-radius: 50%;
		display: grid;
		place-items: center;
		box-shadow: inset 0 0 0 1px color-mix(in srgb, currentColor 30%, transparent);
	}
	.prev i {
		width: 0.45rem;
		height: 0.45rem;
		border-radius: 50%;
	}
	.swatch input {
		position: absolute;
		opacity: 0;
	}
	.swatch span {
		display: block;
		width: 1.6rem;
		height: 1.6rem;
		border-radius: 50%;
		border: 2px solid transparent;
		cursor: pointer;
	}
	.swatch input:checked + span {
		border-color: var(--text);
	}
	.swatch input:focus-visible + span {
		outline: 2px solid var(--text);
	}
	/* Amostras fiéis: a própria matiz do tema (--hue-* é a fonte única — o
	   --accent resolve nela), então a cor mostrada é sempre a aplicada. */
	span[data-accent='green'] { background: var(--hue-green); }
	span[data-accent='blue'] { background: var(--hue-blue); }
	span[data-accent='purple'] { background: var(--hue-purple); }
	span[data-accent='pink'] { background: var(--hue-pink); }
	span[data-accent='red'] { background: var(--hue-red); }
	span[data-accent='orange'] { background: var(--hue-orange); }
	span[data-accent='yellow'] { background: var(--hue-yellow); }
	span[data-accent='teal'] { background: var(--hue-teal); }
	span[data-accent='gray'] { background: var(--hue-gray); }
	table {
		border-collapse: collapse;
	}
	td {
		padding: 0.3rem 0.75rem 0.3rem 0;
	}
	.error {
		color: var(--danger);
	}
	.ok {
		color: var(--accent);
	}
	.data {
		flex: 1;
		max-width: 32rem;
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}
	.data form {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		max-width: none;
	}
	.row {
		display: flex;
		gap: 0.5rem;
		align-items: center;
		flex-wrap: wrap;
	}
	.check {
		display: flex;
		gap: 0.4rem;
		align-items: center;
	}
	.days {
		display: flex;
		gap: 0.6rem;
		flex-wrap: wrap;
		border: 1px solid var(--border);
		border-radius: 0.4rem;
	}
	.token {
		display: block;
		padding: 0.5rem;
		background: var(--surface-2);
		border-radius: 0.4rem;
		overflow-wrap: anywhere;
	}
	.btn {
		display: inline-block;
		padding: 0.4rem 0.8rem;
		border: 1px solid var(--border);
		border-radius: 0.4rem;
		text-decoration: none;
	}
	.danger {
		color: var(--danger);
		border: 1px solid color-mix(in srgb, var(--danger) 40%, var(--border));
		background: none;
	}
	.danger:hover {
		background: color-mix(in srgb, var(--danger) 10%, transparent);
	}
	@media (max-width: 700px) {
		.layout {
			flex-direction: column;
		}
	}
</style>
