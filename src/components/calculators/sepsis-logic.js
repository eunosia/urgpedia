/**
 * sepsis-logic.js — Lógica de SepsisCalculator, separada del componente para
 * poder probarla con Node (npm test).
 *
 * ⚠️ PILOTO — VALIDACIÓN CLÍNICA PENDIENTE. Las fórmulas y los cortes de este
 * archivo se movieron SIN CAMBIOS desde SepsisCalculator.astro (auditoría
 * 2026-12-09, hallazgo 21), salvo las categorías de qSOFA:
 *  - qSOFA tiene dos categorías: negativo (0-1) y positivo (2-3), decisión del
 *    dueño del 2026-12-11 (antes 0 bajo, 1 intermedio, ≥2 alto). Fuentes:
 *    Singer M et al. JAMA 2016;315(8):801-810 (Sepsis-3, Box 4) y Seymour CW
 *    et al. JAMA 2016;315(8):762-774. Los criterios no cambian y son los de
 *    Singer 2016: FR ≥22/min, PAS ≤100 mm Hg, estado mental alterado
 *    (Glasgow < 15). La Surviving Sepsis Campaign 2021 (Evans L et al.,
 *    Intensive Care Med 2021;47(11):1181-1247) recomienda no usar qSOFA como
 *    herramienta única de tamizaje.
 *  - Pendiente del dueño: la dosis de bolo (30 mL/kg) se declara "de
 *    referencia", sin documento.
 * No embeber el componente en una página mientras eso siga pendiente.
 */
import { reunir } from './datos.js';

/** Nombre visible de cada campo, para decir cuál falta. */
export const NOMBRES_SEPSIS = {
	fr: 'frecuencia respiratoria',
	pas: 'PA sistólica',
	pad: 'PA diastólica',
	mental: 'estado mental',
	peso: 'peso',
};

/**
 * `mental` es una lista de tres estados: '' (sin dato), '0' (no) y '1' (sí).
 * Sin dato no es "no".
 * @param {Record<'fr' | 'pas' | 'pad' | 'mental' | 'peso', ReturnType<typeof import('./datos.js').leerDato>>} datos
 */
export function calcularSepsis(datos) {
	const pedir = (/** @type {string[]} */ campos) => reunir(datos, NOMBRES_SEPSIS, campos);

	// PAM (presión arterial media): (PAS + 2*PAD) / 3
	let r = pedir(['pas', 'pad']);
	const pam = r.ok ? { estado: 'valor', valor: (r.v.pas + 2 * r.v.pad) / 3 } : r.salida;

	// qSOFA (Sepsis-3; Singer 2016, Seymour 2016): +1 FR>=22, +1 PAS<=100,
	// +1 estado mental alterado. Se calcula solo cuando los tres criterios
	// están disponibles.
	r = pedir(['fr', 'pas', 'mental']);
	/** @type {{ estado: string, [k: string]: unknown }} */
	let qsofa;
	if (!r.ok) {
		qsofa = r.salida;
	} else {
		const score = (r.v.fr >= 22 ? 1 : 0) + (r.v.pas <= 100 ? 1 : 0) + (r.v.mental >= 1 ? 1 : 0);
		// 2-3 positivo; 0-1 negativo. El negativo no lleva color de "bajo riesgo":
		// no cumplir 2 criterios no debe retrasar el estudio ni el tratamiento
		// (Singer 2016), y qSOFA es poco sensible para tamizaje (SSC 2021).
		qsofa =
			score >= 2
				? { estado: 'valor', valor: score, categoria: 'positivo', nivel: 'high' }
				: { estado: 'valor', valor: score, categoria: 'negativo' };
	}

	// Bolo inicial de cristaloides: peso * 30 mL/kg
	r = pedir(['peso']);
	const bolo = r.ok ? { estado: 'valor', valor: r.v.peso * 30 } : r.salida;

	return { pam, qsofa, bolo };
}
