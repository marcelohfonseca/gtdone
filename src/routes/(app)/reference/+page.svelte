<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import ItemList from '#lib/components/ItemList.svelte';
	import { postAction } from '#lib/client/actions.ts';
	import type { PageProps } from './$types';
	import { usePrefs, useT } from '#lib/prefs-context.ts';

	let { data }: PageProps = $props();
	const t = useT();
	const prefs = usePrefs();
	let title = $state('');
	let error = $state('');

	async function add(e: SubmitEvent) {
		e.preventDefault();
		if (!title.trim()) return;
		// kind='reference' basta: a referência fica só aqui (estado interno 'inbox').
		error = (await postAction('capture', { title, kind: 'reference' })) ?? '';
		if (!error) title = '';
	}
</script>

<svelte:head><title>{t('Referência')} · GTDone</title></svelte:head>

<h1 class="titled"><Icon name="reference" size={24} />{t('Referência')}</h1>
<p class="subtitle">
	{t('Informações para consultar, sem ação associada. Organize com tags, adicione subitens como passos e converta em ação, projeto ou objetivo quando fizer sentido.')}
</p>

<form class="add" onsubmit={add}>
	<input
		bind:value={title}
		placeholder={t('Nova referência… (Enter para adicionar)')}
		aria-label={t('Nova referência')}
		onkeydown={(e) => e.key === 'Escape' && ((title = ''), e.currentTarget.blur())}
	/>
</form>
{#if error}<p class="error">{t.msg(error)}</p>{/if}

<ItemList
	items={data.items}
	today={data.today}
	projects={data.projects}
	areas={data.areas}
	contacts={data.contacts}
	tags={data.tags}
	showArea={data.filter.area == null}
	groupBy="context"
	limitPerGroup={Number(prefs().listGroupLimit)}
	searchWithin={t('Buscar nas referências')}
	emptyText={t('Nenhuma referência.')}
/>

<style>
	.subtitle {
		color: var(--muted);
		font-size: 0.9rem;
	}
	/* Entrada sublinhada, como a entrada rápida e a página de projetos;
	   mesma folga de 1.25rem do RapidEntry até a barra da lista. */
	.add {
		margin-bottom: 1.25rem;
	}
	.add input {
		width: 100%;
		box-sizing: border-box;
		border: none;
		border-bottom: 1px solid var(--border);
		border-radius: 0;
		background: transparent;
		padding: 0.45rem 0.1rem;
	}
	.add input:focus {
		border-bottom-color: var(--accent);
	}
	.error {
		color: var(--danger);
	}
</style>
