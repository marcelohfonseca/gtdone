// Os pontos de conclusão avisam o layout por evento customizado (como o
// `gtdone:focus-tags` do editor); só o layout conhece as preferências e decide
// som/confete — um único lugar aplica, os sites só relatam.
import { CELEBRATE_EVENT, type CelebrationKind, type CelebrateDetail } from '#lib/celebration.ts';

export function celebrate(kind: CelebrationKind, detail: Omit<CelebrateDetail, 'kind'> = {}) {
	if (typeof window === 'undefined') return;
	window.dispatchEvent(new CustomEvent<CelebrateDetail>(CELEBRATE_EVENT, { detail: { kind, ...detail } }));
}
