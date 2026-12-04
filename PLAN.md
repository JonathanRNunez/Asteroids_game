# Plan de nuevas funcionalidades — Asteroids

Documento de trabajo. Cada paso está pensado para hacerse y probarse por separado.
Marcar la casilla al terminar y anotar cualquier desviación del plan.

- **Estado:** Fase A completada · Fase B completada · Fase C completada
- **Última actualización:** 2026-12-04
- **Restricciones vigentes:** vanilla JS, sin dependencias, sin build, canvas 800×600, un solo `game.js` (IIFE), funciona desde `file://`.

---

## Decisiones acordadas

1. **Entrega por fases**: A (combate y recompensa) → B (jefe) → C (peligros ambientales). Se prueba cada fase antes de empezar la siguiente.
2. **Agujero negro letal**: caer en el horizonte mata. El escudo absorbe la caída y expulsa a la nave con invulnerabilidad temporal.
3. **Sin progresión persistente**: la profundidad viene de los sistemas de la partida, no de desbloqueos.
4. **Balance centralizado** en constantes al inicio de `game.js`, al estilo de `SHIP`, `POWERUP` y `ASTEROID`.

## Convenciones

- Nombres de funciones y constantes en inglés, igual que el código existente.
- Textos de UI en inglés (`SCORE`, `WAVE`, `HOSTILE SIGNAL`…), coherentes con el juego actual.
- Cada sistema nuevo se resetea en `initMenu()` y `startGame()`.
- Todo cambio de balance va en las constantes, no disperso por las funciones.
- Al cerrar cada fase: actualizar `README.md` y verificar que no se añadió ningún archivo de build.

## Verificación manual

```bash
python -m http.server 8000
# abrir http://localhost:8000
```

- Comprobar también apertura directa de `index.html` (`file://`).
- Captura visual con Chrome headless si hace falta:
  `"C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new --screenshot=out.png http://localhost:8000`
- Revisar consola sin errores, reinicio limpio (Enter tras game over) y pausa con `P`/`Esc`.

---

# Fase A — Combate y recompensa

Objetivo: una amenaza nueva (OVNI) y cuatro cápsulas nuevas que hagan las partidas más variadas.
No toca el jefe ni los peligros ambientales.

## A1. Infraestructura de estado y configuración

- [x] Añadir constantes `UFO`, `POWERUP_LASER`, `POWERUP_SLOW`, `POWERUP_MAGNET`, `POWERUP_BOMB` (o entradas en `POWERUP`).
- [x] Añadir arrays `ufos = []` y `enemyBullets = []`.
- [x] Resetear ambos en `initMenu()` y `startGame()`.
- [x] Ampliar `ship.buffs` en `spawnShip()` con `laser`, `slow`, `magnet`.
- [x] Resetear los buffs nuevos en `killShip()`.
- [x] Dejar el HUD preparado para listar más buffs (sin dibujarlos aún).

**Criterio:** el juego arranca y se juega exactamente igual que antes; sin errores en consola.

## A2. Power-up: láser perforante

- [x] Al recoger `laser`, activar `ship.buffs.laser = BUFF_TIME` y mostrar toast.
- [x] En `shoot()`, añadir `pierce: 3` a la bala si el buff está activo.
- [x] En `collide()`, si la bala tiene `pierce > 0`, decrementarla y no borrarla; evitar el `break` actual y no golpear dos veces el mismo asteroide.
- [x] Dibujar la bala como trazo alargado/brillante cuando lleva `pierce`.
- [x] Añadir icono en `strokePowerupGlyph()` y timer en el HUD.

**Criterio:** una bala atraviesa hasta 3 asteroides; al expirar el buff, el disparo vuelve a la normalidad.

## A3. Power-up: tiempo bala

- [x] Calcular `worldDt = dt * (ship.buffs.slow > 0 ? 0.4 : 1)` en `update()`.
- [x] Pasar `worldDt` a `updateAsteroids`, `updateUfos` y `updateEnemyBullets` (no a la nave, partículas ni timers).
- [x] Tinte azulado suave en pantalla mientras dura.
- [x] Icono de reloj y timer en el HUD.

**Criterio:** durante 6 s las rocas y las balas enemigas van al 40 %; la nave mantiene su velocidad y el buff expira solo.

## A4. Power-up: imán

- [x] En `updatePowerups(dt)`, atraer cápsulas dentro de 170 px hacia la nave.
- [x] Añadir icono de herradura y timer en el HUD.

**Criterio:** las cápsulas cercanas se acercan de forma visible; fuera de rango no se mueven.

## A5. Power-up: bomba

- [x] Al recogerla, ejecutar `detonateBomb()`: destruir todos los asteroides en pantalla sin generar fragmentos y puntuar al 50 %.
- [x] Efecto de anillo expansivo + flash + screen shake.
- [x] Dejar un hook `damageBoss(15)` para la Fase B (en A no existe el jefe; comentario `// TODO Fase B`).
- [x] Peso bajo en `POWERUP` para que sea rara.

**Criterio:** la bomba limpia la pantalla al instante y la oleada avanza; no rompe el combo ni genera hijos.

## A6. OVNI: lógica

- [x] Temporizador de aparición desde la oleada 2: 14 s inicial, −0,8 s por oleada, mínimo 7 s, máximo 1 activo.
- [x] Entrada por un borde, cruce con deriva vertical suave y salida sin wrap.
- [x] Disparo dirigido a la nave cada 1,8 s con ±0,1 rad de imprecisión hacia `enemyBullets`.
- [x] Colisiones: bala de jugador ↔ OVNI (2 impactos), OVNI ↔ nave, bala enemiga ↔ nave (respeta escudo e invulnerabilidad).
- [x] Al morir: 300 × combo, explosión, sonido y 1 cápsula garantizada.
- [x] Las balas enemigas no destruyen asteroides.

**Criterio:** el OVNI aparece, dispara, puede matarte, se le puede destruir y desaparece al salir de pantalla sin bloquear el fin de oleada.

## A7. OVNI: presentación

- [x] `drawUfos()` y `drawEnemyBullets()` con estilo coherente (líneas neón, glow suave).
- [x] Aviso "HOSTILE SIGNAL" + sirena 0,6 s antes de entrar.
- [x] Sonidos nuevos en el módulo `Sound`: aviso, disparo enemigo, explosión del OVNI.
- [x] Estela tenue del OVNI.

**Criterio:** se entiende de dónde viene la amenaza y se distingue visualmente de las balas del jugador.

## A8. Cierre de la Fase A

- [x] Modo `#dev`: con `location.hash === '#dev'`, atajos `1` OVNI, `2` jefe, `3` agujero negro, `4` cápsula aleatoria, `5` saltar oleada. (`2` y `3` muestran un aviso hasta que existan en las fases B y C.)
- [x] Actualizar `README.md`: tabla de power-ups y controles nuevos.
- [x] Prueba completa: partida nueva, pausa, reinicio, `file://`, 60 s de juego sin errores.
- [x] Revisar que no haya archivos nuevos de build/dependencias.

**Definición de terminado:** las 4 cápsulas y el OVNI funcionan juntos, el HUD no se solapa y el juego sigue siendo jugable a 800×600.

---

# Fase B — Jefe CORE WARDEN

Objetivo: un hito cada 5 oleadas que cambie el ritmo y dé un objetivo claro.

## B1. Aparición y estado

- [x] Constante `BOSS` (`every: 5`, `hpBase: 70`, `hpStep: 20`, `coreR: 18`, `burstEvery: 3.5`…).
- [x] Objeto `boss = null`, reseteado en `initMenu()` y `startGame()`.
- [x] En `nextWave()`: si `wave % 5 === 0`, invocar `spawnBoss()` en lugar de la oleada normal.
- [x] Cambiar la condición de oleada completada a `!boss && asteroids.length === 0`.
- [x] El jefe no se ve afectado por el tiempo bala.

**Criterio:** en la oleada 5 aparece el jefe, no hay oleada normal, y al morir avanza a la 6.

## B2. Combate del jefe

- [x] Movimiento lento con rebote en los bordes (sin wrap) y rotación suave.
- [x] Vida `70 + 20 × tier`; contacto con la nave = muerte.
- [x] Balas del jugador: daño ×1 al cuerpo, ×3 al núcleo.
- [x] Núcleo expuesto 2,5 s cada 7 s (indicador visual claro).
- [x] `damageBoss(amount)` con flash de daño y sin números flotantes (mantener estilo minimalista).
- [x] Muerte: 3 explosiones escalonadas, +2000 puntos, 2 cápsulas garantizadas y `boss = null`.

**Criterio:** la pelea dura entre 10 y 20 s con disparo normal y se puede ganar sin recibir daño si se juega bien.

## B3. Ataques y limpieza

- [x] Ráfaga radial de 8 fragmentos (asteroides tamaño 1) cada 3,5 s, con velocidad outward.
- [x] Los fragmentos puntúan y pueden soltar cápsulas con la lógica existente.
- [x] Evitar acumulación excesiva: límite de fragmentos vivos (p. ej. 16).
- [x] Al morir el jugador, el jefe y sus fragmentos permanecen.

**Criterio:** el jefe presiona sin llenar la pantalla; el conteo de oleada no se bloquea por fragmentos huérfanos.

## B4. HUD y aviso

- [x] Barra de vida centrada bajo `WAVE`, con nombre `CORE WARDEN` y marca del núcleo.
- [x] Banner de oleada especial para el jefe.
- [x] La barra desaparece limpiamente al morir el jefe.

**Criterio:** se lee la vida de un vistazo y no se solapa con SCORE, BEST, WAVE ni LIVES.

## B5. Dibujo y sonido

- [x] Cuerpo del jefe (asteroide grande con detalle), núcleo brillante pulsante.
- [x] Estado "agrietado" según vida restante.
- [x] Sonidos: aparición, daño, exposición del núcleo, muerte.
- [x] `damageBoss()` conectado a la bomba (cerrar el TODO de A5).

**Criterio:** el estado del jefe (vida, núcleo expuesto, muerte) se entiende solo por lo visual y lo sonoro.

## B6. Cierre de la Fase B

- [x] Actualizar `README.md` con la sección del jefe.
- [x] Prueba: oleadas 5 y 10, muerte durante el jefe, reinicio, bomba contra el jefe.
- [x] Ajustar `hpBase`/`hpStep` si la pelea se siente corta o larga.

**Definición de terminado:** el jefe es un pico de dificultad justo, no un saco de vida, y el juego vuelve a la normalidad tras él.

---

# Fase C — Peligros ambientales

Objetivo: que las oleadas se sientan distintas sin añadir menús ni sistemas de progresión.

## C1. Modificadores de oleada

- [x] A partir de la oleada 3, ~35 % de probabilidad de modificador; nunca en oleada de jefe.
- [x] Tipos: `GRAVITY WELL` y `METEOR SHOWER` (ampliable).
- [x] Anuncio en el banner de oleada (subtítulo) y reset al empezar la siguiente.
- [x] El estado del modificador se resetea en `startGame()`.

**Criterio:** el banner dice qué modifier toca y la oleada se comporta en consecuencia.

## C2. Agujero negro: física

- [x] Constante `HAZARD`: radio de influencia 240 px, horizonte 26 px, fuerza 300, duración 18 s.
- [x] Atraer nave, asteroides, OVNIs y cápsulas con fuerza decreciente según la distancia.
- [x] El empuje de la nave (340) permite escapar hasta ~40 px del centro.
- [x] Dentro del horizonte: muerte; con escudo, se rompe, expulsa a la nave y da invulnerabilidad.
- [x] Los asteroides que caen se destruyen y cuentan para limpiar la oleada.
- [x] El jefe no se ve afectado.

**Criterio:** se puede cruzar la zona con cuidado, pero quedarse cerca mata; no se puede abusar para limpiar oleadas sin riesgo.

## C3. Agujero negro: presentación

- [x] Disco negro, anillo de acreción giratorio, arcos de lente y partículas espirales.
- [x] Tinte/viñeta de peligro y sonido grave de fondo mientras está activo.
- [x] Aviso al aparecer y al desaparecer.

**Criterio:** se identifica al instante como peligro y no se confunde con un asteroide.

## C4. Cometas

- [x] Con modificador `METEOR SHOWER`, 1–2 cometas por oleada en momentos aleatorios.
- [x] Cruce recto a 260–340 px/s, sin wrap, con estela de partículas.
- [x] Se eliminan al salir de pantalla; no generan fragmentos; 150 puntos.
- [x] Colisión con nave = muerte; se pueden destruir a tiros.

**Criterio:** el cometa es rápido y legible, y su salida no bloquea el fin de oleada.

## C5. Variantes de asteroide

- [x] `makeAsteroid(x, y, size, variant)` con variantes `normal`, `crystal`, `armored`.
- [x] **Cristal**: cian, se parte en 3 fragmentos, ×1,5 puntos.
- [x] **Blindado**: 2 impactos, el primero agrieta, no se parte, ×2 puntos.
- [x] Probabilidad creciente desde la oleada 3 (~10 % cada variante).
- [x] Estilo visual diferenciado sin salir de la paleta actual.

**Criterio:** se distingue una variante de otra y el jugador adapta el disparo (cristal = área, blindado = insistir).

## C6. Cierre de la Fase C

- [x] Actualizar `README.md`: modificadores, cometas y variantes.
- [x] Prueba completa de una partida larga (oleadas 1–10) en `file://` y por HTTP.
- [x] Revisar rendimiento: sin tirones con jefe + agujero negro + fragmentos.
- [x] Balance final de pesos, vida y probabilidades.

**Definición de terminado:** dos partidas seguidas se sienten distintas, sin que ningún peligro haga la partida injusta.

---

# Registro de progreso

| Fecha | Fase | Paso | Notas |
|---|---|---|---|
| 2026-12-02 | A | A1–A8 | Completada: OVNI, 4 power-ups, HUD, modo `#dev` y README. Verificado en Chrome headless sin errores. |
| 2026-12-02 | B | B1 | Completada: detección de oleada múltiplo de 5, invocación de jefe (`spawnBoss`), ajuste de condición de fin de oleada y atajo dev (`2`). |
| 2026-12-03 | B | B1–B6 | Completada: jefe conectado a `update`/`render`, daño cuerpo/núcleo, ráfagas con tope de 16 (sus fragmentos estallan al morir el jefe para no bloquear la oleada), HUD con barra y marca de núcleo, dibujo agrietado y muerte escalonada. Se restauró `detonateBomb()` (se había perdido al añadir el jefe en `7af26f1`) y la bomba ahora hace 15 de daño al jefe. `hpBase 70 / hpStep 20` se mantiene: ~10-15 s de pelea con puntería normal. Verificado en Chrome headless (oleadas 5 y 10, muerte, bomba) sin errores. |
| 2026-12-04 | C | C1–C6 | Completada: modificadores `GRAVITY WELL` / `METEOR SHOWER` desde la oleada 3 (35 %, nunca en jefe) con subtítulo en el banner; agujero negro con atracción de nave/asteroides/OVNIs/cápsulas, muerte en el horizonte y expulsión con escudo; cometas 1–2 por oleada con estela y 150 puntos; variantes cristal (3 fragmentos, ×1,5) y blindado (2 impactos, ×2), con probabilidad creciente del 10 % al 22 %; sonido grave y viñeta del pozo; README actualizado. La bomba también destruye cometas (50 % de puntos) para mantener la sensación de limpieza. Verificado con harness en Chrome headless: variantes, atracción, horizonte con/sin escudo, cometas, banner, jefe + pozo + cometas y 600 pasos sin errores. |

## Ideas aparcadas (no implementar aún)

- Tabla de récords top 5 con iniciales.
- Modos Time Attack / Supervivencia / Zen.
- Gamepad API y controles táctiles.
- Música dinámica por capas y logros locales.
