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
| Bomba | Limpia la pantalla al instante (sin fragmentos) |
| Vida extra | +1 vida (máximo 5) |

## Hostiles

Desde la oleada 2 aparece un **OVNI cazador** cada cierto tiempo. Cruza la pantalla con una deriva suave, dispara a la nave y suelta una cápsula garantizada al destruirlo. Necesita 2 impactos y otorga 300 puntos (con el multiplicador de combo).

## Combo

Encadena destrucciones para subir el multiplicador (x2, x3, x4, x5). La racha se pierde si pasan 3 s sin destruir nada o si la nave recibe un golpe real; el escudo no rompe el combo.

## Detalles

- Canvas lógico de **800×600**, escalado responsivamente por CSS sin deformarse.
- Física con inercia, wrap-around en los bordes y asteroides que se parten en dos.
- Oleadas progresivas, 3 vidas, invulnerabilidad tras reaparecer y récord en `localStorage`.
- OVNI cazador con disparo dirigido desde la oleada 2.
- Sonido sintetizado con Web Audio API: no hay archivos de audio.
- Modo de pruebas: abre `index.html#dev` y, durante la partida, usa `1` (OVNI), `4` (cápsula aleatoria) y `5` (saltar oleada). `2` y `3` quedan reservados para el jefe y los peligros ambientales.
- Licencia GPL-3.0 (ver `LICENSE`).
