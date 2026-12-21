<script lang="ts">
	// Busca local em pílula — o padrão das páginas de listagem (o mesmo do
	// ItemList): ícone de lupa, borda arredondada, foco acende no destaque,
	// Esc limpa. Uma fonte única do padrão, em vez de CSS copiado por página.
	import Icon from './Icon.svelte';
	import { useT } from '#lib/prefs-context.ts';

	let {
		value = $bindable(''),
		placeholder,
		label
	}: { value?: string; placeholder: string; label?: string } = $props();

	const t = useT();
</script>

<label class="within">
	<Icon name="search" size={15} />
	<input
		type="search"
		bind:value
		placeholder={t(placeholder)}
		aria-label={t(label ?? placeholder)}
		onkeydown={(e) => e.key === 'Escape' && ((value = ''), e.currentTarget.blur())}
	/>
</label>

<style>
	.within {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		height: calc(2rem + 6px);
		box-sizing: border-box;
		padding: 0 0.15rem 0 0.7rem;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--surface);
		color: var(--muted);
	}
	.within:focus-within {
		border-color: var(--accent);
	}
	.within input {
		width: 12rem;
		max-width: 45vw;
		border: none;
		background: transparent;
		padding: 0.2rem 0;
		font-size: 0.85rem;
		color: var(--text);
	}
	.within input:focus {
		outline: none;
	}
	.within input::-webkit-search-cancel-button {
		-webkit-appearance: none;
	}
</style>
