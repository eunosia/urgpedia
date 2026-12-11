/**
 * Pruebas de la lógica de las calculadoras nativas (DKA y sepsis).
 *
 *   npm test        (node --test tests/*.test.mjs ; solo Node, sin dependencias)
 *
 * Qué fijan (auditoría 2026-12-09, hallazgo 21):
 *  - un dato sin ingresar no produce resultado y se nombra;
 *  - "falta un dato", "no cumple criterio" y "valor" son estados distintos;
 *  - las fórmulas dan lo mismo que antes de separar la lógica del componente,
 *    salvo dos decisiones del dueño del 2026-12-11: sodio corregido con 2,4 por
 *    100 mg/dL (Hillier 1999) y qSOFA en dos categorías (Singer 2016; Seymour
 *    2016).
 * No validan ningún corte clínico: esa validación sigue pendiente del dueño.
 * Los valores de entrada son arbitrarios, elegidos para caer a cada lado de
 * los cortes que el código ya tenía.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { leerDato, reunir, textoFalta } from '../src/components/calculators/datos.js';
import { calcularDka } from '../src/components/calculators/dka-logic.js';
import { calcularSepsis } from '../src/components/calculators/sepsis-logic.js';

const L = leerDato;
const dka = (c) => calcularDka({ glucosa: L(c.glucosa), ph: L(c.ph), hco3: L(c.hco3), na: L(c.na), cl: L(c.cl) });
const sepsis = (c) =>
	calcularSepsis({ fr: L(c.fr), pas: L(c.pas), pad: L(c.pad), mental: L(c.mental), peso: L(c.peso, { mayorQueCero: true }) });

test('leerDato: vacío no es cero', () => {
	assert.deepEqual(L(''), { estado: 'vacio' });
	assert.deepEqual(L('   '), { estado: 'vacio' });
	assert.deepEqual(L(undefined), { estado: 'vacio' });
	assert.deepEqual(L(null), { estado: 'vacio' });
	assert.deepEqual(L('0'), { estado: 'ok', valor: 0 });
	assert.deepEqual(L('7.25'), { estado: 'ok', valor: 7.25 });
});

test('leerDato: lo que no es un número, o es negativo, no es válido', () => {
	assert.deepEqual(L('abc'), { estado: 'no_valido' });
	assert.deepEqual(L('7abc'), { estado: 'no_valido' }); // parseFloat lo habría leído como 7
	assert.deepEqual(L('-1'), { estado: 'no_valido' });
	assert.deepEqual(L('Infinity'), { estado: 'no_valido' });
	assert.deepEqual(L('0', { mayorQueCero: true }), { estado: 'no_valido' });
});

test('reunir y textoFalta nombran lo que falta y lo que no es válido', () => {
	const r = reunir({ a: L(''), b: L('-2'), c: L('3') }, { a: 'uno', b: 'dos', c: 'tres' }, ['a', 'b', 'c']);
	assert.equal(r.ok, false);
	assert.deepEqual(r.salida, { estado: 'falta', faltan: ['uno'], noValidos: ['dos'] });
	assert.equal(textoFalta(r.salida), 'Falta: uno · No válido: dos');
});

test('DKA: formulario vacío → todas las salidas en "falta", con sus campos', () => {
	const r = dka({});
	assert.deepEqual(r.naCorr, { estado: 'falta', faltan: ['sodio', 'glucosa'], noValidos: [] });
	assert.deepEqual(r.ag, { estado: 'falta', faltan: ['sodio', 'cloro', 'bicarbonato'], noValidos: [] });
	assert.deepEqual(r.osm, { estado: 'falta', faltan: ['sodio', 'glucosa'], noValidos: [] });
	assert.deepEqual(r.sev, { estado: 'falta', faltan: ['pH', 'bicarbonato'], noValidos: [] });
});

test('DKA: la severidad exige pH y bicarbonato; con uno solo no clasifica', () => {
	// Antes: un pH en rango "leve" con el bicarbonato sin ingresar salía "Leve".
	assert.deepEqual(dka({ ph: '7.28' }).sev, { estado: 'falta', faltan: ['bicarbonato'], noValidos: [] });
	assert.deepEqual(dka({ hco3: '8' }).sev, { estado: 'falta', faltan: ['pH'], noValidos: [] });
});

test('DKA: con los dos datos y ninguno en rango, "sin criterio" (no es "falta")', () => {
	assert.deepEqual(dka({ ph: '7.4', hco3: '24' }).sev, { estado: 'sin_criterio' });
});

test('DKA: la severidad es la más grave de los dos criterios (como antes)', () => {
	assert.deepEqual(dka({ ph: '7.28', hco3: '17' }).sev, { estado: 'valor', categoria: 'leve', nivel: 'low' });
	assert.deepEqual(dka({ ph: '7.28', hco3: '12' }).sev, { estado: 'valor', categoria: 'moderada', nivel: 'mid' });
	assert.deepEqual(dka({ ph: '6.9', hco3: '17' }).sev, { estado: 'valor', categoria: 'grave', nivel: 'high' });
	assert.deepEqual(dka({ ph: '7.4', hco3: '9' }).sev, { estado: 'valor', categoria: 'grave', nivel: 'high' });
});

test('DKA: anion gap y osmolalidad no cambiaron', () => {
	const r = dka({ na: '140', glucosa: '100', cl: '100', hco3: '24' });
	assert.equal(r.ag.valor, 16); // 140 - (100 + 24)
	assert.equal(dka({ na: '140', glucosa: '180' }).osm.valor, 290); // 2*140 + 180/18
});

test('DKA: sodio corregido con 2,4 mEq/L por cada 100 mg/dL (Hillier 1999)', () => {
	assert.equal(dka({ na: '140', glucosa: '100' }).naCorr.valor, 140); // 140 + 2.4 * 0
	assert.equal(dka({ na: '130', glucosa: '600' }).naCorr.valor, 142); // 130 + 2.4 * 5
	// Igual al 0,024 por mg/dL de calculadoras/glicemia.md del contenido.
	for (const [na, glucosa] of [[128, 350], [135, 1000], [140, 240]]) {
		const v = dka({ na: String(na), glucosa: String(glucosa) }).naCorr.valor;
		assert.ok(Math.abs(v - (na + 0.024 * (glucosa - 100))) < 1e-9, `${na}, ${glucosa}: ${v}`);
	}
});

test('DKA: un valor negativo no se calcula y se nombra', () => {
	const r = dka({ na: '-140', glucosa: '100', cl: '100', hco3: '24' });
	assert.deepEqual(r.naCorr, { estado: 'falta', faltan: [], noValidos: ['sodio'] });
	assert.deepEqual(r.ag, { estado: 'falta', faltan: [], noValidos: ['sodio'] });
});

test('sepsis: formulario vacío → todas las salidas en "falta"', () => {
	const r = sepsis({});
	assert.deepEqual(r.pam, { estado: 'falta', faltan: ['PA sistólica', 'PA diastólica'], noValidos: [] });
	assert.deepEqual(r.qsofa, { estado: 'falta', faltan: ['frecuencia respiratoria', 'PA sistólica', 'estado mental'], noValidos: [] });
	assert.deepEqual(r.bolo, { estado: 'falta', faltan: ['peso'], noValidos: [] });
});

test('sepsis: estado mental sin elegir no cuenta como "no"', () => {
	const r = sepsis({ fr: '18', pas: '120', mental: '' });
	assert.deepEqual(r.qsofa, { estado: 'falta', faltan: ['estado mental'], noValidos: [] });
	assert.equal(sepsis({ fr: '18', pas: '120', mental: '0' }).qsofa.valor, 0);
	assert.equal(sepsis({ fr: '18', pas: '120', mental: '1' }).qsofa.valor, 1);
});

test('sepsis: el puntaje qSOFA suma los tres criterios (como antes)', () => {
	assert.equal(sepsis({ fr: '22', pas: '100', mental: '1' }).qsofa.valor, 3);
	assert.equal(sepsis({ fr: '21', pas: '101', mental: '0' }).qsofa.valor, 0);
	assert.equal(sepsis({ fr: '30', pas: '130', mental: '0' }).qsofa.valor, 1);
});

test('sepsis: qSOFA tiene dos categorías, negativo 0-1 y positivo 2-3 (Singer 2016)', () => {
	const negativo = (valor) => ({ estado: 'valor', valor, categoria: 'negativo' });
	const positivo = (valor) => ({ estado: 'valor', valor, categoria: 'positivo', nivel: 'high' });
	assert.deepEqual(sepsis({ fr: '21', pas: '101', mental: '0' }).qsofa, negativo(0));
	// Antes, 1 punto salía "intermedio" (nivel 'mid'); ya no existe esa categoría.
	assert.deepEqual(sepsis({ fr: '22', pas: '101', mental: '0' }).qsofa, negativo(1));
	assert.deepEqual(sepsis({ fr: '21', pas: '100', mental: '0' }).qsofa, negativo(1));
	assert.deepEqual(sepsis({ fr: '21', pas: '101', mental: '1' }).qsofa, negativo(1));
	assert.deepEqual(sepsis({ fr: '22', pas: '100', mental: '0' }).qsofa, positivo(2));
	assert.deepEqual(sepsis({ fr: '22', pas: '101', mental: '1' }).qsofa, positivo(2));
	assert.deepEqual(sepsis({ fr: '21', pas: '100', mental: '1' }).qsofa, positivo(2));
	assert.deepEqual(sepsis({ fr: '22', pas: '100', mental: '1' }).qsofa, positivo(3));
});

test('sepsis: PAM y bolo dan lo mismo que antes; peso cero o negativo no es válido', () => {
	assert.equal(sepsis({ pas: '120', pad: '60' }).pam.valor, 80); // (120 + 2*60) / 3
	assert.equal(sepsis({ peso: '70' }).bolo.valor, 2100); // 70 * 30
	assert.deepEqual(sepsis({ peso: '0' }).bolo, { estado: 'falta', faltan: [], noValidos: ['peso'] });
	assert.deepEqual(sepsis({ peso: '-70' }).bolo, { estado: 'falta', faltan: [], noValidos: ['peso'] });
});
