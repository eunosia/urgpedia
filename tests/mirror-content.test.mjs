/**
 * Prueba de scripts/mirror-content.mjs: qué se copia del repo de contenido y
 * qué no. La meta del repo (README, reglas para sesiones de IA, docs/,
 * scripts/, .github/) nunca debe terminar como página del manual.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readdirSync, statSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'mirror-content.mjs');

function archivos(dir, base = dir, out = []) {
	for (const name of readdirSync(dir)) {
		const full = join(dir, name);
		if (statSync(full).isDirectory()) archivos(full, base, out);
		else out.push(relative(base, full));
	}
	return out.sort();
}

test('copia el contenido, salta la meta del repo y conserva el andamiaje', () => {
	const raiz = mkdtempSync(join(tmpdir(), 'urgpedia-mirror-'));
	try {
		const src = join(raiz, 'src');
		const dest = join(raiz, 'dest');
		const poner = (ruta) => {
			mkdirSync(dirname(ruta), { recursive: true });
			writeFileSync(ruta, 'x');
		};
		// Contenido.
		poner(join(src, 'calculadoras.md'));
		poner(join(src, 'calculadoras', 'glicemia.md'));
		// Meta del repo de contenido: no se copia.
		for (const meta of ['README.md', 'CLAUDE.md', 'AGENTS.md', 'intro-test.md', 'home.html', 'CODEOWNERS']) {
			poner(join(src, meta));
		}
		poner(join(src, '.claude', 'CLAUDE.md'));
		poner(join(src, '.github', 'workflows', 'validate.yml'));
		poner(join(src, 'docs', 'validacion-semanal.md'));
		poner(join(src, 'scripts', 'test-calculadoras.mjs'));
		// Andamiaje del sitio en el destino: se conserva. Lo sincronizado antes: se borra.
		poner(join(dest, 'index.mdx'));
		poner(join(dest, 'blog', 'entrada.mdx'));
		poner(join(dest, 'pagina-vieja.md'));

		execFileSync(process.execPath, [SCRIPT, src, dest], { stdio: 'pipe' });

		assert.deepEqual(archivos(dest), ['blog/entrada.mdx', 'calculadoras.md', 'calculadoras/glicemia.md', 'index.mdx']);
	} finally {
		rmSync(raiz, { recursive: true, force: true });
	}
});
