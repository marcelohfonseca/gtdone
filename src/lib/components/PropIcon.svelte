<script lang="ts">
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

	const PATHS: Record<PropIconName, string> = {
		state: 'M7 6l6 6-6 6M13 6l6 6-6 6',
		tags: 'M3 4h8l9 9-8 8-9-9V4z',
		category: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5',
		time: 'M12 7v5l3 2',
		energy: 'M6 20v-5M12 20V9M18 20V4',
		due: 'M5 21V4M5 4h11l-2 4 2 4H5',
		start: 'M4 10h16M9 3v4M15 3v4',
		repeat: 'M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3',
		project: 'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z',
		goal: '',
		sequence: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
		area: 'M4 4h6v6H4zM14 4h6v6h-6zM14 14h6v6h-6zM4 14h6v6H4z',
		close: 'M6 6l12 12M18 6L6 18'
	};
</script>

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
	{#if name === 'goal'}
		<circle cx="12" cy="12" r="9" />
		<circle cx="12" cy="12" r="5" />
		<circle cx="12" cy="12" r="1" />
	{/if}
</svg>

<style>
	svg {
		flex: none;
		display: block;
	}
</style>
