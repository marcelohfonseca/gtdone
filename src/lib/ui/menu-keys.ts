// Navegação por teclado de menus, tablists e radiogroups: as setas, Home e End
// percorrem os itens focáveis do container que recebe o `onkeydown` — o mesmo
// comportamento que MenuSelect/PropPopover já têm, extraído para valer também
// nos menus do cabeçalho e das páginas.
//
// Menu (role="menu") é vertical: ArrowUp/ArrowDown. Tablist e radiogroup
// aceitam o eixo horizontal (ArrowLeft/ArrowRight) além do vertical, como o
// padrão WAI-ARIA. Em radiogroups CADA passo também ativa a opção (o padrão do
// app: o grupo de temas nas Preferências dispara change a cada seta); em
// menus/tablists só move o foco — Enter/Espaço continuam ativando sozinhos.

const ITEM_SELECTOR = '[role="menuitem"], [role="tab"], [role="radio"], a[href], button:not(:disabled)';

export function onMenuKeydown(e: KeyboardEvent): void {
	const container = e.currentTarget as HTMLElement | null;
	if (!container) return;
	const horizontal = container.getAttribute('role') === 'tablist' || container.getAttribute('role') === 'radiogroup';
	const forward = e.key === 'ArrowDown' || (horizontal && e.key === 'ArrowRight');
	const back = e.key === 'ArrowUp' || (horizontal && e.key === 'ArrowLeft');
	const home = e.key === 'Home';
	const end = e.key === 'End';
	if (!forward && !back && !home && !end) return;
	const items = [...container.querySelectorAll<HTMLElement>(ITEM_SELECTOR)];
	if (!items.length) return;
	const current = items.indexOf(document.activeElement as HTMLElement);
	let next: number;
	if (home) next = 0;
	else if (end) next = items.length - 1;
	else if (current < 0) next = forward ? 0 : items.length - 1;
	else next = forward ? (current + 1) % items.length : (current - 1 + items.length) % items.length;
	const target = items[next];
	if (!target) return;
	e.preventDefault();
	target.focus();
	// Radiogroup: cada passo ativa a opção (o "cada passo dispara change" do app).
	if (target.getAttribute('role') === 'radio') target.click();
}
