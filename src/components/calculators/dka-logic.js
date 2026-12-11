/**
 * dka-logic.js — Lógica de DkaCalculator, separada del componente para poder
 * probarla con Node (npm test).
 *
 * ⚠️ PILOTO — VALIDACIÓN CLÍNICA PENDIENTE. Las fórmulas y los cortes de este
 * archivo se movieron SIN CAMBIOS desde DkaCalculator.astro (auditoría
 * 2026-12-09, hallazgo 21), salvo el factor del sodio corregido:
 *  - Sodio corregido: factor 2,4 mEq/L por cada 100 mg/dL de glucosa
 *    (decisión del dueño, 2026-12-11; antes 1,6). Fuente: Hillier TA, Abbott
 *    RD, Barrett EJ. Am J Med 1999;106(4):399-403 [A]. Es el mismo 0,024 por
 *    mg/dL del contenido (calculadoras/glicemia.md). La relación no es lineal:
 *    en ese estudio 1,6 calzó hasta 400 mg/dL y cerca de 4,0 sobre 400. La
 *    base de 100 mg/dL no tiene fuente leída (el resumen no la dice).
 *    [A]: se leyó solo el resumen.
 *  - Severidad "ADA" por pH y HCO3: sin documento ni año.
 * No embeber el componente en una página mientras eso siga pendiente.
 */
import { reunir } from './datos.js';

/** Nombre visible de cada campo, para decir cuál falta. */
export const NOMBRES_DKA = {
	glucosa: 'glucosa',
	ph: 'pH',
	hco3: 'bicarbonato',
	na: 'sodio',
	cl: 'cloro',
};

/**
 * @param {Record<'glucosa' | 'ph' | 'hco3' | 'na' | 'cl', ReturnType<typeof import('./datos.js').leerDato>>} datos
 */
export function calcularDka(datos) {
	const pedir = (/** @type {string[]} */ campos) => reunir(datos, NOMBRES_DKA, campos);

	// Sodio corregido: Na + 2.4 * ((glucosa - 100) / 100).
	// Factor 2,4 por 100 mg/dL: Hillier TA et al., Am J Med 1999;106:399-403 [A].
	let r = pedir(['na', 'glucosa']);
	const naCorr = r.ok ? { estado: 'valor', valor: r.v.na + 2.4 * ((r.v.glucosa - 100) / 100) } : r.salida;

	// Anion gap: Na - (Cl + HCO3)
	r = pedir(['na', 'cl', 'hco3']);
	const ag = r.ok ? { estado: 'valor', valor: r.v.na - (r.v.cl + r.v.hco3) } : r.salida;

	// Osmolalidad efectiva: 2*Na + glucosa/18
	r = pedir(['na', 'glucosa']);
	const osm = r.ok ? { estado: 'valor', valor: 2 * r.v.na + r.v.glucosa / 18 } : r.salida;

	// Severidad DKA (ADA), por pH y HCO3. Se toma la categoría más grave entre
	// ambos criterios cuando difieren. Exige LOS DOS datos: con uno solo no se
	// clasifica (antes, un pH leve con el bicarbonato sin ingresar salía "Leve").
	// Con los dos presentes y ninguno en rango, el estado es 'sin_criterio',
	// distinto de 'falta'.
	r = pedir(['ph', 'hco3']);
	/** @type {{ estado: string, [k: string]: unknown }} */
	let sev;
	if (!r.ok) {
		sev = r.salida;
	} else {
		const { ph, hco3 } = r.v;
		const rank = { leve: 1, moderada: 2, grave: 3 };
		const nivel = { leve: 'low', moderada: 'mid', grave: 'high' };
		const byPh = ph < 7.0 ? 'grave' : ph < 7.25 ? 'moderada' : ph <= 7.3 ? 'leve' : null;
		const byHco3 = hco3 < 10 ? 'grave' : hco3 < 15 ? 'moderada' : hco3 <= 18 ? 'leve' : null;
		/** @type {'leve' | 'moderada' | 'grave' | null} */
		let categoria = null;
		for (const c of /** @type {const} */ ([byPh, byHco3])) {
			if (c && (!categoria || rank[c] > rank[categoria])) categoria = c;
		}
		sev = categoria ? { estado: 'valor', categoria, nivel: nivel[categoria] } : { estado: 'sin_criterio' };
	}

	return { naCorr, ag, osm, sev };
}
