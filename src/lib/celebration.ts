// Celebração de conclusão: decide o que acontece (som/confete) a partir das
// preferências. Puro e sem DOM, para ser testado em Node.

export type CelebrationKind = 'item' | 'project' | 'goal';

// Opções da preferência `completeSound`; 'off' é o padrão (comportamento histórico).
export const SOUND_OPTIONS = ['off', 'ding', 'pop', 'chime'] as const;
export type SoundOption = (typeof SOUND_OPTIONS)[number];

export type Celebration = { sound: Exclude<SoundOption, 'off'> | null; confetti: boolean };

export type CelebrateDetail = {
	kind: CelebrationKind;
	/** Cores sugeridas (área do projeto/objetivo); nulas caem no destaque do tema. */
	colors?: (string | null)[];
	/** Origem do confete (centro do controle concluído); sem ela, um ponto alto da tela. */
	x?: number;
	y?: number;
};

// Os pontos de conclusão avisam por este evento; o layout (app) escuta e aplica.
export const CELEBRATE_EVENT = 'gtdone:celebrate';

/**
 * Som vale para qualquer conclusão (ação, projeto, objetivo); o confete é
 * reservado aos marcos — projetos e objetivos — e nunca às ações comuns.
 * Valores fora das opções (banco antigo, detalhe malformado) caem no "nada".
 */
export function celebrationFor(
	kind: CelebrationKind,
	completeSound: string,
	completeConfetti: string
): Celebration {
	const sound =
		SOUND_OPTIONS.includes(completeSound as SoundOption) && completeSound !== 'off'
			? (completeSound as Exclude<SoundOption, 'off'>)
			: null;
	return { sound, confetti: kind !== 'item' && completeConfetti === 'on' };
}
