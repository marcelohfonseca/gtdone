<script lang="ts">
	// Barra fina de progresso (concluídos ÷ total) com rótulo opcional "feitos/total".
	let {
		done,
		total,
		label,
		tint
	}: { done: number; total: number; label: string; tint?: string | null } = $props();
	const pct = $derived(total > 0 ? Math.round((done / total) * 100) : 0);
</script>

<div class="progress" title={`${done}/${total} (${pct}%)`}>
	<div class="bar" role="progressbar" aria-label={label} aria-valuemin="0" aria-valuemax={total} aria-valuenow={done}>
		<span class:full={total > 0 && done >= total} style:width={`${pct}%`} style:--fill={tint ?? undefined}></span>
	</div>
	<span class="count">{done}/{total}</span>
</div>

<style>
	.progress {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		min-width: 0;
	}
	.bar {
		flex: 1;
		min-width: 3.5rem;
		height: 6px;
		border-radius: 3px;
		background: var(--surface-2);
		overflow: hidden;
	}
	.bar span {
		display: block;
		height: 100%;
		border-radius: 3px;
		background: var(--fill, var(--accent));
		transition: width 0.2s ease;
	}
	.count {
		font-size: 0.78rem;
		color: var(--muted);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
</style>
