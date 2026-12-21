// Confete de celebração: canvas fixo e efêmero, sem dependências — nasce no
// ponto concluído e se remove sozinho. prefers-reduced-motion desliga tudo.
import { isHue } from '#lib/hues.ts';

type BurstOpts = { x?: number; y?: number; colors?: (string | null)[] };

const LIFE = 1400; // ms

// Canvas não resolve var(): matiz nomeada vira o valor computado do tema.
function hueValue(color: string): string {
	const v = getComputedStyle(document.documentElement).getPropertyValue(`--hue-${color}`).trim();
	return v || color;
}

function palette(colors: (string | null)[] | undefined): string[] {
	const picked = (colors ?? [])
		.filter((c): c is string => c != null)
		.map((c) => (isHue(c) ? hueValue(c) : c));
	const style = getComputedStyle(document.documentElement);
	const accent = style.getPropertyValue('--accent').trim();
	const base = picked[0] ?? accent ?? '#2ea043';
	// Canvas não resolve var(): dourado e âmbar saem do tema atual (estrela e
	// aviso); os hex históricos são só o fallback se a leitura vier vazia.
	const gold = style.getPropertyValue('--star').trim() || '#ffd60a';
	const amber = style.getPropertyValue('--warn').trim() || '#f3f5f8';
	// A cor do dono (ou do tema) repetida, com dourado e um claro para brilho.
	return [base, base, gold, amber];
}

export function confettiBurst({ x, y, colors }: BurstOpts = {}): void {
	if (typeof window === 'undefined') return;
	if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

	const W = window.innerWidth;
	const H = window.innerHeight;
	const ox = x ?? W / 2;
	const oy = y ?? Math.round(H * 0.22);
	const dpr = window.devicePixelRatio || 1;

	const canvas = document.createElement('canvas');
	canvas.width = W * dpr;
	canvas.height = H * dpr;
	canvas.style.cssText = `position:fixed;inset:0;width:${W}px;height:${H}px;pointer-events:none;z-index:9999`;
	document.body.appendChild(canvas);
	const g = canvas.getContext('2d');
	if (!g) {
		canvas.remove();
		return;
	}
	g.scale(dpr, dpr);

	const pal = palette(colors);
	const parts = Array.from({ length: 90 }, () => {
		// Cone para cima: sobe, o arrasto segura e a gravidade devolve.
		const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.9;
		const sp = 4 + Math.random() * 8;
		return {
			x: ox,
			y: oy,
			vx: Math.cos(a) * sp,
			vy: Math.sin(a) * sp,
			w: 5 + Math.random() * 5,
			h: 8 + Math.random() * 6,
			rot: Math.random() * Math.PI * 2,
			vr: (Math.random() - 0.5) * 0.3,
			color: pal[Math.floor(Math.random() * pal.length)],
			wob: Math.random() * Math.PI * 2,
			wsp: 0.08 + Math.random() * 0.12
		};
	});

	const start = performance.now();
	const frame = (now: number) => {
		const k = Math.min(1, (now - start) / LIFE);
		g.clearRect(0, 0, W, H);
		const alpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1;
		for (const p of parts) {
			p.vy += 0.22;
			p.vx *= 0.985;
			p.wob += p.wsp;
			p.x += p.vx + Math.sin(p.wob) * 0.6;
			p.y += p.vy;
			p.rot += p.vr;
			g.save();
			g.globalAlpha = alpha;
			g.translate(p.x, p.y);
			g.rotate(p.rot);
			g.fillStyle = p.color;
			g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
			g.restore();
		}
		if (k < 1) requestAnimationFrame(frame);
		else canvas.remove();
	};
	requestAnimationFrame(frame);
}
