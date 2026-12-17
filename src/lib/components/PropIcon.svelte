<script lang="ts">
	import Icon from './Icon.svelte';

	type PropIconName =
		| 'state'
		| 'tags'
		| 'category'
		| 'time'
		| 'energy'
		| 'due'
		| 'start'
		| 'repeat'
		| 'project'
		| 'goal'
		| 'sequence'
		| 'area'
		| 'close';

	let { name, size = 16 }: { name: PropIconName; size?: number } = $props();

	// Desenhos idênticos ao conjunto único (src/lib/icons.ts): delegam ao Icon
	// para não manter duas cópias do mesmo path.
	const SHARED = ['close', 'goal', 'project', 'repeat'] as const;
	const shared = $derived((SHARED as readonly string[]).includes(name));

	const PATHS: Record<PropIconName, string> = {
		state: 'M7 6l6 6-6 6M13 6l6 6-6 6',
		tags: 'M3 4h8l9 9-8 8-9-9V4z',
		category: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5',
		time: 'M12 7v5l3 2',
		energy: 'M6 20v-5M12 20V9M18 20V4',
		due: 'M5 21V4M5 4h11l-2 4 2 4H5',
		start: 'M4 10h16M9 3v4M15 3v4',
		repeat: '',
		project: '',
		goal: '',
		sequence: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
		area: 'M4 4h6v6H4zM14 4h6v6h-6zM14 14h6v6h-6zM4 14h6v6H4z',
		close: ''
	};
</script>

{#if shared}
	<Icon name={name as (typeof SHARED)[number]} {size} />
{:else}
	<svg
		width={size}
		height={size}
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.8"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		{#if PATHS[name]}<path d={PATHS[name]} />{/if}
		{#if name === 'tags'}<circle cx="7.5" cy="8.5" r="1.2" />{/if}
		{#if name === 'time'}<circle cx="12" cy="12" r="9" />{/if}
		{#if name === 'start'}<rect x="4" y="5" width="16" height="15" rx="2" />{/if}
	</svg>
{/if}

<style>
	svg {
		flex: none;
		display: block;
	}
</style>
