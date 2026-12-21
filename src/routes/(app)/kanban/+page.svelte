<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { postAction } from '#lib/client/actions.ts';
	import { useT } from '#lib/prefs-context.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const t = useT();
	let name = $state('');
	let groupBy = $state('state');
	let projectId = $state('');
	let error = $state('');

	const GROUPINGS = [
		['state', 'Estado (lista GTD)'],
		['project', 'Projeto'],
		['area', 'Área'],
		['custom', 'Colunas personalizadas']
	] as const;
	const GROUPING_LABEL: Record<string, string> = Object.fromEntries(GROUPINGS);

	const projectOf = (id: number | null) => data.projects.find((p) => p.id === id);

	async function create(e: SubmitEvent) {
		e.preventDefault();
		const err = await postAction('createBoard', { name, groupBy, projectId });
		error = err ?? '';
		// Mesma regra das outras criações: o campo limpa só quando o quadro foi criado.
		if (!err) name = '';
	}
</script>

<svelte:head><title>Kanban · GTDone</title></svelte:head>

<h1 class="titled"><Icon name="kanban" size={24} />Kanban</h1>
<p class="subtitle">{t('Quadros com as suas ações. Crie várias visões, cada uma com seu agrupamento, colunas e filtro de projeto.')}</p>

<form class="add" onsubmit={create}>
	<input bind:value={name} placeholder={t('Novo quadro… (Enter para criar)')} aria-label={t('Novo quadro')} required />
	<select bind:value={groupBy} aria-label={t('Agrupar por')}>
		{#each GROUPINGS as [v, l] (v)}<option value={v}>{t(l)}</option>{/each}
	</select>
	<select bind:value={projectId} aria-label={t('Apenas o projeto')}>
		<option value="">{t('Todos os projetos')}</option>
		{#each data.projects as p (p.id)}<option value={String(p.id)}>{p.name}</option>{/each}
	</select>
	<button type="submit">{t('Criar')}</button>
</form>
{#if error}<p class="error">{t.msg(error)}</p>{/if}

<ul class="boards">
	{#each data.boards as b (b.id)}
		<li>
			<a class="bcard" href={`/kanban/${b.id}`}>
				<span class="tile"><Icon name="kanban" size={20} /></span>
				<span class="main">
					<span class="name">{b.name}</span>
					<span class="meta">
						{t('Agrupado por {label}', { label: t(GROUPING_LABEL[b.groupBy] ?? b.groupBy) })}
						{#if b.projectId != null && projectOf(b.projectId)}
							<span class="dot" aria-hidden="true"></span>{t('Apenas {name}', { name: projectOf(b.projectId)!.name })}
						{/if}
					</span>
				</span>
				<Icon name="chevron-right" size={16} />
			</a>
		</li>
	{:else}
		<li class="empty"><Icon name="kanban" size={28} /><p>{t('Nenhum quadro.')}</p></li>
	{/each}
</ul>

<style>
	.subtitle {
		color: var(--muted);
	}
	.add {
		display: flex;
		gap: 0.6rem;
		flex-wrap: wrap;
		margin: 0.75rem 0 1rem;
	}
	.add input {
		flex: 1;
		min-width: 12rem;
	}
	.error {
		color: var(--danger);
	}

	/* Cartões de quadro na linguagem de ProjectRow/GoalRow: tile, nome, fatos, seta. */
	.boards {
		list-style: none;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
	}
	.bcard {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		padding: 0.65rem 0.75rem;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 10px;
		color: var(--text);
		text-decoration: none;
		transition: border-color 0.12s ease;
	}
	.bcard:hover {
		border-color: color-mix(in srgb, var(--muted) 55%, var(--border));
	}
	.tile {
		flex: none;
		width: 2.6rem;
		height: 2.6rem;
		border-radius: 8px;
		display: flex;
		align-items: center;
		justify-content: center;
		background: color-mix(in srgb, var(--muted) 16%, var(--surface-2));
		color: var(--muted);
		transition: color 0.12s ease;
	}
	.bcard:hover .tile {
		color: var(--text);
	}
	.main {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}
	.name {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.meta {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		min-width: 0;
		font-size: 0.8rem;
		color: var(--muted);
	}
	.dot {
		flex: none;
		width: 3px;
		height: 3px;
		border-radius: 50%;
		background: var(--muted);
	}
	.bcard > :global(svg:last-child) {
		color: var(--muted);
	}

	/* Estado vazio no padrão de projects/goals/tags: ícone grande + frase. */
	li.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.3rem;
		padding: 2.5rem 1rem;
		color: var(--muted);
		text-align: center;
	}
</style>
