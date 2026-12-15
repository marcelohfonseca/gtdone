<script lang="ts">
	import { ICONS, type IconName, type Shape } from '#lib/icons.ts';

	let { name, size = 18, fill = false }: { name: IconName; size?: number; fill?: boolean } = $props();

	const shapes = $derived<readonly Shape[]>(ICONS[name]);
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill={fill ? 'currentColor' : 'none'}
	stroke="currentColor"
	stroke-width="1.8"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#each shapes as shape, i (i)}
		{#if 'd' in shape}
			<path d={shape.d} />
		{:else if 'c' in shape}
			<circle cx={shape.c[0]} cy={shape.c[1]} r={shape.c[2]} />
		{:else}
			<rect x={shape.r[0]} y={shape.r[1]} width={shape.r[2]} height={shape.r[3]} rx={shape.r[4]} />
		{/if}
	{/each}
</svg>

<style>
	svg {
		flex: none;
		display: block;
	}
</style>
