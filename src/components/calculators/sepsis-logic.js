/**
 * sepsis-logic.js — Lógica de SepsisCalculator, separada del componente para
 * poder probarla con Node (npm test).
 *
 * ⚠️ PILOTO — VALIDACIÓN CLÍNICA PENDIENTE. Las fórmulas y los cortes de este
 * archivo se movieron SIN CAMBIOS desde SepsisCalculator.astro (auditoría
 * 2026-12-09, hallazgo 21). Pendiente del dueño:
 *  - El nivel "intermedio" para qSOFA = 1 no tiene fuente; otra implementación
 *    del dueño (bounded-calcs, specs/qsofa.yaml) define dos categorías y cita
 *    la fuente (hallazgo 148).
 *  - La dosis de bolo (30 mL/kg) se declara "de referencia", sin documento.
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

	// qSOFA (Sepsis-3): +1 FR>=22, +1 PAS<=100, +1 estado mental alterado.
	// Se calcula solo cuando los tres criterios están disponibles.
	r = pedir(['fr', 'pas', 'mental']);
	/** @type {{ estado: string, [k: string]: unknown }} */
	let qsofa;
	if (!r.ok) {
		qsofa = r.salida;
	} else {
		const score = (r.v.fr >= 22 ? 1 : 0) + (r.v.pas <= 100 ? 1 : 0) + (r.v.mental >= 1 ? 1 : 0);
		// ≥2 alto riesgo; 1 intermedio; 0 bajo.
		qsofa = { estado: 'valor', valor: score, nivel: score >= 2 ? 'high' : score === 1 ? 'mid' : 'low' };
	}

	// Bolo inicial de cristaloides: peso * 30 mL/kg
	r = pedir(['peso']);
	const bolo = r.ok ? { estado: 'valor', valor: r.v.peso * 30 } : r.salida;

	return { pam, qsofa, bolo };
}
