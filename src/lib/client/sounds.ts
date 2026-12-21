// Sons de conclusão sintetizados com WebAudio — nenhum arquivo, sem licença de
// terceiros e funcionando offline no PWA. O contexto só nasce no primeiro toque,
// que sempre vem de um gesto do usuário, então o autoplay nunca bloqueia.

let ctx: AudioContext | undefined;

function audio(): AudioContext | null {
	if (typeof window === 'undefined') return null;
	const AC =
		window.AudioContext ??
		(window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
	if (!AC) return null;
	ctx ??= new AC();
	if (ctx.state === 'suspended') void ctx.resume();
	return ctx;
}

function tone(
	ac: AudioContext,
	at: number,
	freq: number,
	dur: number,
	gain = 0.16,
	type: OscillatorType = 'sine',
	slideTo?: number
) {
	const osc = ac.createOscillator();
	osc.type = type;
	osc.frequency.setValueAtTime(freq, at);
	if (slideTo != null) osc.frequency.exponentialRampToValueAtTime(slideTo, at + dur);
	const g = ac.createGain();
	g.gain.setValueAtTime(gain, at);
	g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
	osc.connect(g).connect(ac.destination);
	osc.start(at);
	osc.stop(at + dur + 0.05);
}

// Toca o som de conclusão; os nomes são as opções da preferência `completeSound`.
export function playCompleteSound(name: string): void {
	const ac = audio();
	if (!ac) return;
	const t = ac.currentTime + 0.02;
	if (name === 'ding') {
		tone(ac, t, 880, 0.35, 0.2);
		tone(ac, t, 1320, 0.25, 0.05);
	} else if (name === 'pop') {
		tone(ac, t, 520, 0.12, 0.22, 'triangle', 180);
	} else if (name === 'chime') {
		// Arpejo curto subindo (mi-sol-dó): discreto e fechado em si mesmo.
		tone(ac, t, 659.25, 0.5, 0.14);
		tone(ac, t + 0.09, 783.99, 0.5, 0.14);
		tone(ac, t + 0.18, 1046.5, 0.7, 0.16);
	}
}
