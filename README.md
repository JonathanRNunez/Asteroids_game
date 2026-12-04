# Asteroids — 800×600

Juego clásico de Asteroids en un único Canvas: sin dependencias, sin build, sin assets externos.

## Ejecutar

Abre `index.html` directamente en el navegador (funciona desde `file://`) o sirve la carpeta:

```bash
python -m http.server 8000
```

y visita `http://localhost:8000`.

## Controles

| Tecla | Acción |
| --- | --- |
| `←` `→` / `A` `D` | Girar |
| `↑` / `W` | Propulsar |
| `Espacio` | Disparar (mantener para fuego continuo) |
| `P` / `Esc` | Pausa |
| `M` | Silenciar |
| `Enter` | Empezar / reiniciar |

## Power-ups

Al destruir asteroides pueden aparecer cápsulas (10 % de probabilidad, con garantía tras 18 destrucciones sin drop):

| Cápsula | Efecto |
| --- | --- |
| Escudo | Absorbe un impacto |
| Triple disparo | 3 balas en abanico durante 10 s |
| Cadencia rápida | Recarga más corta durante 10 s |
| Láser | Las balas atraviesan hasta 3 asteroides durante 8 s |
| Tiempo bala | Asteroides y disparos enemigos al 40 % durante 6 s |
| Imán | Atrae cápsulas cercanas durante 10 s |
| Bomba | Limpia asteroides y cometas al instante (sin fragmentos) |
| Vida extra | +1 vida (máximo 5) |

## Hostiles

Desde la oleada 2 aparece un **OVNI cazador** cada cierto tiempo. Cruza la pantalla con una deriva suave, dispara a la nave y suelta una cápsula garantizada al destruirlo. Necesita 2 impactos y otorga 300 puntos (con el multiplicador de combo).

## Peligros ambientales

Desde la oleada 3, aproximadamente un 35 % de las oleadas trae un modificador que se anuncia en el banner (nunca en oleadas de jefe):

- **GRAVITY WELL** — un pozo gravitatorio de 240 px de radio atrae nave, asteroides, OVNIs y cápsulas durante 18 s. Su disco central de 26 px mata al instante; con escudo, lo rompe y expulsa la nave con invulnerabilidad. Los asteroides que caen cuentan para limpiar la oleada y el jefe no se ve afectado.
- **METEOR SHOWER** — 1–2 cometas cruzan la pantalla a 260–340 px/s en momentos aleatorios. Dejan estela de partículas, no se parten, valen 150 puntos y matan al impactar en la nave. Se pueden destruir a tiros o con la bomba.

## Variantes de asteroide

Desde la oleada 3 aparecen variantes con probabilidad creciente (empieza en ~10 % cada una y sube con la oleada hasta un tope). Los fragmentos que generan vuelven a ser normales.

- **Cristal** (cian): se parte en 3 fragmentos y otorga ×1,5 puntos.
- **Blindado** (gris): necesita 2 impactos, el primero lo agrieta, no se parte y otorga ×2 puntos.

## Jefe: CORE WARDEN

Cada 5 oleadas (5, 10, 15…) aparece el **CORE WARDEN** en lugar de la oleada normal. Entra desde arriba, se mueve despacio rebotando en los bordes y lanza una ráfaga radial de 8 fragmentos cada 3,5 s (máximo 16 fragmentos suyos vivos).

| Parte | Daño recibido |
| --- | --- |
| Cuerpo | Daño normal (1 por bala) |
| Núcleo | ×3, solo durante los 2,5 s de cada 7 s en que está expuesto |

El núcleo cerrado se ve pequeño y apagado; al abrirse brilla en ámbar y se dibuja un anillo. Su vida aparece en la barra bajo `WAVE` (el rombo de la derecha se ilumina con el núcleo expuesto). Al morir estalla en tres oleadas de explosiones, deja 2 cápsulas y otorga 2000 puntos; sus fragmentos restantes estallan con él, así que la oleada avanza en cuanto cae. La bomba le hace 15 de daño.

## Combo

Encadena destrucciones para subir el multiplicador (x2, x3, x4, x5). La racha se pierde si pasan 3 s sin destruir nada o si la nave recibe un golpe real; el escudo no rompe el combo.

## Detalles

- Canvas lógico de **800×600**, escalado responsivamente por CSS sin deformarse.
- Física con inercia, wrap-around en los bordes y asteroides que se parten en dos (en tres si son de cristal).
- Oleadas progresivas, 3 vidas, invulnerabilidad tras reaparecer y récord en `localStorage`.
- OVNI cazador con disparo dirigido desde la oleada 2.
- Jefe CORE WARDEN cada 5 oleadas, con núcleo expuesto intermitente.
- Modificadores de oleada desde la oleada 3: GRAVITY WELL y METEOR SHOWER.
- Variantes de asteroide cristal y blindado desde la oleada 3.
- Sonido sintetizado con Web Audio API: no hay archivos de audio.
- Modo de pruebas: abre `index.html#dev` y, durante la partida, usa `1` (OVNI), `2` (jefe), `3` (agujero negro), `4` (cápsula aleatoria) y `5` (saltar oleada).
- Licencia GPL-3.0 (ver `LICENSE`).
