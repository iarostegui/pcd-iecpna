const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright');

const origin = process.env.PCD_BROWSER_URL || 'http://127.0.0.1:8082';
const evidence = process.env.PCD_EVIDENCE || '/tmp/pcd-evidence';
const sizes = [[320,568],[360,800],[390,844],[412,915],[768,1024],[1024,768],[1280,720],[1366,768],[1440,900],[1920,1080],[2560,1440],[844,390],[1093,614]];
const person = { ficha_id: 41, persona_id: 6, nombres: 'PERSONA DE PRUEBA', apellido_paterno: 'ALFA',
  apellido_materno: 'BETA', numero_documento: '10987654', tipo_documento: 'DNI', digitador: 'UAT',
  created_at: '2026-12-06T12:00:00Z', tipo_ficha: 'PERSONA', puede_editar: false };
const sede = { id: 1, nombre: 'SEDE DE PRUEBA', codigo: 'UAT', presbiterio_id: 1 };
const presbiterio = { id: 1, codigo: 'LIM', nombre: 'Lima' };
const me = perfil => ({ usuario_id: 1, usuario_nombre: 'USUARIO DE PRUEBA', perfil, presbiterio_id: 1,
  presbiterio_nombre: 'Lima', sede_nombre: sede.nombre, sede_id: perfil === 'REPORTES' ? null : 1,
  csrf_token: 'token-ficticio', cr001_activo: true, geo_estado: 'DENEGADA' });

async function main() {
  await fs.mkdir(evidence, { recursive: true });
  const chromiumArgs = process.env.PCD_CHROMIUM_BIN ? ['--no-sandbox'] : [];
  const browser = await chromium.launch({ executablePath: process.env.PCD_CHROMIUM_BIN, args: chromiumArgs });
  const rows = ['viewport,screen,css-px,dpr,overflow,result'];
  try {
    for (const [width, height] of sizes) {
      const context = await browser.newContext({ viewport: { width, height }, locale: 'es-PE',
        timezoneId: 'America/Lima', deviceScaleFactor: [1366, 1093].includes(width) ? 1.25 : 1 });
      const page = await context.newPage();
      page.setDefaultTimeout(4500);
      await page.clock.setFixedTime(new Date('2026-12-06T12:00:00Z'));
      let profile = null;
      let personSaves = 0;
      let groupSaves = 0;
      const unexpected = [];
      page.on('pageerror', error => unexpected.push(error.message));
      page.on('console', message => {
        if (message.type() === 'error' && !message.text().includes('401 (Unauthorized)')) unexpected.push(message.text());
      });
      page.on('dialog', dialog => dialog.accept());
      await page.route('**/api/v1/**', async route => {
        const request = route.request();
        const url = new URL(request.url());
        const endpoint = url.pathname.replace('/api/v1', '');
        const json = async data => route.fulfill({ json: data });
        switch (endpoint) {
          case '/presbiterios': return json([presbiterio]);
          case '/auth/me':
            return profile ? json(me(profile)) : route.fulfill({ status: 401, json: { error: { code: 'unauthorized', message: 'Sin sesión' } } });
          case '/auth/login': profile = 'DIGITADOR'; return json(me(profile));
          case '/auth/logout': profile = null; return json({});
          case '/sedes': return json({ items: [sede], similares: [], advertencia: null });
          case '/personas': return json({ items: [], total: 0, pagina: 1, tamano: 10 });
          case '/ubigeos': return json([{ codigo: '15', nombre: 'Lima' }]);
          case '/catalogos': return json([]);
          case '/personas/coincidencias-dni': return json({ local: [person], otra_sede: false });
          case '/fichas/operativas':
          case '/fichas/operativas/busqueda': return json({ items: [person], total: 2, pagina: Number(url.searchParams.get('pagina') || 1), tamano: 1 });
          case '/fichas/operativas/41': return json({ ...person, persona: person, datos: {}, version: 1 });
          case '/personas/registro':
            const data = request.postDataJSON();
            personSaves++;
            if (personSaves === 1) {
              assert.equal(data.fecha_nacimiento, '2024-02-29');
              assert.equal(data.ficha_vinculo_id, undefined);
            } else {
              assert.equal(data.ficha_vinculo_id, person.ficha_id);
            }
            return json({ ficha_id: personSaves === 1 ? 42 : 44, persona_id: 6,
              persona_reutilizada: personSaves === 2, advertencias: [] });
          case '/grupos/lider-busqueda': return json({ ...person, id: 6 });
          case '/grupos/coincidencias': return json([{ grupo_id: 9, nombre: 'GC DE PRUEBA', lider_nombre: 'PERSONA DE PRUEBA' }]);
          case '/personas/6/grupos':
            assert.equal(request.postDataJSON().fecha_inicio, '2026-12-05');
            groupSaves++;
            return json({ ficha_id: 43 });
          case '/reportes/resumen-avance': return json({ hoy: '2026-12-06', filas: [{
            sede_id: 1, sede: sede.nombre, presbiterio_id: 1, presbiterio: 'Lima', presbiterio_codigo: 'LIM',
            personas: 1, lideres: 1, primera_persona: '2026-12-06', ultima_persona: '2026-12-06',
            ultimo_lider: '2026-12-06', dias_actividad: 1, participa_hoy: 1, digitadores_hoy: 1,
            digitadores_semana: 1, asignados: 5, nunca: 4, sin_geo: 1, dni_duplicados: 0,
            dias: { '2026-12-06': [1, 1] },
          }] });
          case '/reportes/avance': return json({ filas: [{ presbiterio: 'Lima', sede: sede.nombre, sede_id: 1,
            altas_persona: 1, altas_gc: 1, correcciones: 0, ultima_alta: '2026-12-06T08:00:00Z' }] });
          default:
            unexpected.push(endpoint);
            return route.fulfill({ status: 500, json: { error: { code: 'unhandled_mock', message: endpoint } } });
        }
      });
      const tag = `${width}x${height}`;
      async function capture(name) {
        const metrics = await page.evaluate(() => ({
          width: document.documentElement.clientWidth,
          scrollWidth: document.documentElement.scrollWidth,
          dpr: devicePixelRatio,
        }));
        assert.ok(metrics.scrollWidth <= metrics.width + 1, `${tag}/${name}: desborde global ${JSON.stringify(metrics)}`);
        await page.screenshot({ path: path.join(evidence, `${tag}-${name}.png`), fullPage: true, animations: 'disabled' });
        rows.push(`${tag},${name},${metrics.width},${metrics.dpr},${metrics.scrollWidth - metrics.width},OK`);
      }

      async function checkRow(locators, columns) {
        const boxes = await Promise.all(locators.map(locator => locator.boundingBox()));
        assert.ok(boxes.every(box => box && box.width >= 100 && box.height >= 40), `${tag}: controles legibles`);
        for (let i = 1; i < boxes.length; i++) {
          const previous = boxes[i - 1];
          const next = boxes[i];
          if (i % columns !== 0) {
            assert.ok(Math.abs(next.y - previous.y) <= 2 && next.x >= previous.x + previous.width,
              `${tag}: controles alineados de izquierda a derecha`);
          } else {
            assert.ok(next.y >= previous.y + previous.height, `${tag}: controles en orden vertical`);
          }
        }
        return boxes;
      }

      await page.goto(origin);
      await page.locator('input[type=password]').waitFor();
      await capture('login');
      await page.locator('select').selectOption('1');
      await page.locator('input:not([type=password])').first().fill('UAT');
      await page.locator('input[type=password]').fill('solo-automatizacion');
      await page.locator('button[type=submit]').click();
      await page.getByRole('button', { name: 'Registrar persona' }).waitFor();
      await capture('digitador');
      await page.getByRole('button', { name: 'Registrar persona' }).click();
      await page.locator('fieldset select').first().selectOption('DNI');
      await page.locator('[name=numero_documento]').fill(person.numero_documento);
      await page.getByRole('button', { name: 'Verificar DNI' }).click();
      await page.getByText('Hay fichas con este DNI en tu sede.').waitFor();
      const columns = width >= 1080 ? 3 : width >= 960 || (width >= 640 && height >= 480) ? 2 : 1;
      const [documentBox] = await checkRow([
        page.locator('fieldset select').first(), page.locator('[name=numero_documento]'),
        page.getByRole('button', { name: 'Verificar DNI' }),
      ], columns);
      const names = ['nombres', 'apellido_paterno', 'apellido_materno'].map(field => page.locator(`[name=${field}]`));
      const [firstNameBox] = await checkRow(names, columns);
      const namesRow = page.locator('.capture-row--three').filter({ has: names[0] });
      const rowBox = await namesRow.boundingBox();
      if (columns === 3) {
        const lastNameBox = await names[2].boundingBox();
        assert.ok(Math.abs(lastNameBox.x + lastNameBox.width - rowBox.x - rowBox.width) <= 2,
          `${tag}: los nombres ocupan todo el ancho de su grilla`);
      }
      const resultBox = await page.getByText('Hay fichas con este DNI en tu sede.').locator('..').boundingBox();
      assert.ok(resultBox.y >= documentBox.y + documentBox.height && firstNameBox.y >= resultBox.y + resultBox.height,
        `${tag}: resultado independiente entre documento y nombres`);
      await names[0].focus();
      await page.keyboard.press('Tab');
      assert.ok(await names[1].evaluate(input => input === document.activeElement));
      await page.keyboard.press('Tab');
      assert.ok(await names[2].evaluate(input => input === document.activeElement));
      await capture('persona-dni');
      await page.getByRole('button', { name: 'Registrar nueva ficha' }).click();
      for (const [field, value] of Object.entries({ nombres: person.nombres, apellido_paterno: person.apellido_paterno,
        apellido_materno: person.apellido_materno, telefono: '5550100' })) {
        await page.locator(`[name=${field}]`).fill(value);
      }
      const birth = page.locator('[name=fecha_nacimiento]');
      const save = page.getByRole('button', { name: 'Registrar ficha', exact: true });
      for (const rejected of ['0226-06-02','20266-06-02','2026-12-06','2026-12-07']) {
        await birth.fill(rejected);
        await save.click();
        await page.locator('#error-fecha_nacimiento').waitFor();
        assert.equal(personSaves, 0);
        assert.equal(await page.locator('[name=nombres]').inputValue(), person.nombres);
      }
      await capture('persona-fecha-invalida');
      if (width === 1093) {
        await birth.fill('');
        await birth.focus();
        await birth.press('ArrowLeft');
        await birth.press('ArrowLeft');
        await birth.press('0');
        await birth.press('2');
        assert.equal(await birth.evaluate(input => input.validity.badInput), true);
        await save.click();
        await page.locator('#error-fecha_nacimiento').waitFor();
        assert.equal(personSaves, 0);
        await capture('fecha-teclado-incompleta');
      }
      await birth.fill('2024-02-29');
      await save.click();
      await page.getByText('Ficha #42 registrada.', { exact: false }).waitFor();
      assert.equal(personSaves, 1);
      await page.getByRole('button', { name: 'Registrar persona' }).click();
      await page.locator('fieldset select').first().selectOption('DNI');
      await page.locator('[name=numero_documento]').fill(person.numero_documento);
      await page.getByRole('button', { name: 'Verificar DNI' }).click();
      await page.getByRole('button', { name: 'Vincular a Persona existente de ficha #41' }).click();
      await page.getByText('La nueva ficha quedará vinculada a la Persona de la ficha #41.').waitFor();
      await capture('persona-vinculo');
      for (const [field, value] of Object.entries({ nombres: person.nombres, apellido_paterno: person.apellido_paterno,
        apellido_materno: person.apellido_materno, telefono: '5550100' })) {
        await page.locator(`[name=${field}]`).fill(value);
      }
      await save.click();
      await page.getByText('Ficha #44 registrada.', { exact: false }).waitFor();
      assert.equal(personSaves, 2);
      await page.getByRole('button', { name: 'Registrar líder de grupo' }).click();
      await page.getByLabel('Número de documento del líder').fill(person.numero_documento);
      await page.getByRole('button', { name: 'Buscar Persona' }).click();
      await page.getByText('Líder:', { exact: false }).waitFor();
      await page.locator('[name=grupo_ya_existe]').selectOption('si');
      await page.locator('[name=nombre]').fill('GC DE PRUEBA');
      await page.getByRole('button', { name: 'Verificar grupo y líder' }).click();
      await page.getByText('GC DE PRUEBA · PERSONA DE PRUEBA').waitFor();
      const fields = keys => keys.map(field => page.locator(`[name=${field}]`));
      const statusBoxes = await checkRow(fields(['grupo_ya_existe', 'estado_gc', 'tipo_gc']), columns);
      const nameBox = await page.locator('[name=nombre]').boundingBox();
      assert.ok(nameBox.y >= statusBoxes[2].y + statusBoxes[2].height);
      if (columns > 1) {
        const verifyBox = await page.getByRole('button', { name: 'Verificar grupo y líder' }).boundingBox();
        const groupNameRow = await page.locator('.capture-row--group-name').boundingBox();
        assert.ok(nameBox.width > verifyBox.width &&
          Math.abs(verifyBox.x + verifyBox.width - groupNameRow.x - groupNameRow.width) <= 2,
          `${tag}: nombre y acción aprovechan todo el ancho con prioridad al nombre`);
      }
      await checkRow(fields(['direccion_lugar', 'referencia']), columns);
      await checkRow(fields(['capacidad', 'cantidad_integrantes_aprox', 'es_matrimonios']), columns);
      const groupDate = page.locator('[name=fecha_inicio]');
      await groupDate.fill('2026-12-06');
      await page.getByRole('button', { name: 'Guardar ficha de líder' }).click();
      await page.locator('#group-date-error').waitFor();
      assert.equal(groupSaves, 0);
      await capture('lider-fecha-invalida');
      await groupDate.fill('2026-12-05');
      await page.getByRole('button', { name: 'Guardar ficha de líder' }).click();
      await page.getByText('Ficha de líder #43 registrada.').waitFor();
      assert.equal(groupSaves, 1);

      await page.getByRole('button', { name: 'Registrar persona' }).click();
      await page.getByRole('button', { name: 'Cancelar registro' }).click();
      await page.getByRole('button', { name: 'Consultar fichas' }).click();
      await page.getByText('Página 1 de 2', { exact: false }).waitFor();
      await page.getByRole('button', { name: 'Siguiente' }).click();
      await page.getByText('Página 2 de 2', { exact: false }).waitFor();
      await page.getByRole('button', { name: 'Buscar', exact: true }).click();
      await page.locator('[name=desde]').fill('2026-12-07');
      await page.locator('[name=hasta]').fill('2026-12-06');
      await page.getByRole('button', { name: 'Aplicar filtros' }).click();
      await page.getByText('La fecha final debe ser igual o posterior a la inicial.').waitFor();
      await page.locator('[name=desde]').fill('2026-12-06');
      await page.getByRole('button', { name: 'Aplicar filtros' }).click();
      await page.getByRole('heading', { name: 'Resultados de búsqueda' }).waitFor();
      await capture('consulta');
      await page.getByRole('button', { name: 'Ver ficha #41' }).click();
      await page.getByText('Solo lectura', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Volver al inicio' }).click();
      await page.getByRole('button', { name: 'Cerrar sesión' }).click();
      await page.locator('input[type=password]').waitFor();

      for (const role of ['ADMIN', 'REPORTES']) {
        profile = role;
        await page.reload();
        await page.getByRole('heading', { name: 'Así vamos hoy' }).waitFor();
        await page.getByRole('table', { name: 'Ranking de inactividad por presbiterio y sede' })
          .getByText('Registrando', { exact: true }).waitFor();
        await capture(`${role.toLowerCase()}-resumen`);
        await page.getByText('Consultar altas y correcciones', { exact: true }).click();
        await page.getByRole('button', { name: 'Consultar avance' }).click();
        await page.getByText('Altas y correcciones por sede', { exact: false }).waitFor();
        if (role === 'REPORTES') assert.equal(await page.getByRole('button', { name: 'Registrar ficha', exact: true }).count(), 0);
        await capture(role.toLowerCase());
      }
      assert.deepEqual(unexpected, []);
      await context.close();
      console.log(`OK ${tag}: flujos y capturas con API simulada`);
    }
  } finally {
    await browser.close();
    await fs.writeFile(path.join(evidence, 'matriz-visual.csv'), rows.join('\n') + '\n');
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
