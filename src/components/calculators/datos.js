/**
 * datos.js — Lectura de los campos de las calculadoras nativas.
 *
 * Regla: un dato sin ingresar NO es cero, ni normal, ni "no cumple criterio".
 * Cada salida de una calculadora está en uno de estos estados, nunca mezclados:
 *
 *   { estado: 'falta', faltan: [...], noValidos: [...] }  no se calcula; se dice qué falta
 *   { estado: 'sin_criterio' }                            están los datos y ninguno cumple
 *   { estado: 'valor', ... }                              resultado
 *
 * Sin dependencias y sin DOM: se prueba con `npm test` (tests/calculators.test.mjs).
 * (auditoría 2026-12-09, hallazgo 21)
 */

/**
 * Lee el texto de un campo numérico.
 * Vacío → 'vacio'. Texto que no es un número, o un número negativo → 'no_valido'.
 * Con `mayorQueCero`, el cero tampoco es válido. Hoy solo el peso de sepsis lo
 * usa.
 * Esto descarta solo una parte de lo imposible y NO es un límite clínico: sin
 * `mayorQueCero` el cero se acepta, así que un pH, un sodio, un bicarbonato o
 * una glucosa de 0 se calculan (con el bicarbonato ingresado, un pH de 0 sale
 * "Grave"). Tampoco hay tope superior. Los límites de entrada necesitan una fuente citada y aún no
 * existen: decidirlos es del dueño.
 *
 * @param {string | null | undefined} texto
 * @param {{ mayorQueCero?: boolean }} [opciones]
 * @returns {{ estado: 'vacio' } | { estado: 'no_valido' } | { estado: 'ok', valor: number }}
 */
export function leerDato(texto, { mayorQueCero = false } = {}) {
	const t = texto == null ? '' : String(texto).trim();
	if (t === '') return { estado: 'vacio' };
	const valor = Number(t);
	if (!Number.isFinite(valor) || valor < 0 || (mayorQueCero && valor === 0)) {
		return { estado: 'no_valido' };
	}
	return { estado: 'ok', valor };
}

/**
 * Reúne los datos que una salida necesita.
 * @param {Record<string, ReturnType<typeof leerDato>>} datos   campo → lectura
 * @param {Record<string, string>} nombres                      campo → nombre visible
 * @param {string[]} campos                                     los que esta salida usa
 * @returns {{ ok: true, v: Record<string, number> } | { ok: false, salida: { estado: 'falta', faltan: string[], noValidos: string[] } }}
 */
export function reunir(datos, nombres, campos) {
	/** @type {string[]} */
	const faltan = [];
	/** @type {string[]} */
	const noValidos = [];
	/** @type {Record<string, number>} */
	const v = {};
	for (const campo of campos) {
		const d = datos[campo] ?? { estado: 'vacio' };
		if (d.estado === 'ok') v[campo] = d.valor;
		else if (d.estado === 'no_valido') noValidos.push(nombres[campo]);
		else faltan.push(nombres[campo]);
	}
	if (faltan.length || noValidos.length) return { ok: false, salida: { estado: 'falta', faltan, noValidos } };
	return { ok: true, v };
}

/**
 * Texto que se muestra cuando una salida no se puede calcular.
 * @param {{ faltan: string[], noValidos: string[] }} salida
 */
export function textoFalta(salida) {
	const partes = [];
	if (salida.faltan.length) partes.push(`Falta: ${salida.faltan.join(', ')}`);
	if (salida.noValidos.length) partes.push(`No válido: ${salida.noValidos.join(', ')}`);
	return partes.join(' · ');
}

/** Texto del estado "están los datos y ninguno cumple un criterio". */
export const TEXTO_SIN_CRITERIO = 'No cumple criterio';
